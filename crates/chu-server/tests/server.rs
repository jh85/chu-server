//! Sessions, lobby, game and store together, over real TCP, with a SQLite
//! file and the record tree in a temporary directory.

use std::path::PathBuf;
use std::time::Duration;

use chu_rules::Backend;
use chu_server::league;
use chu_server::lobby::LobbyMsg;
use chu_server::{store, Config, Server};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::tcp::{OwnedReadHalf, OwnedWriteHalf};
use tokio::net::{TcpListener, TcpStream};

const SFEN: &str = "g10k/12/12/12/12/11R/12/12/12/12/12/K11 b - 1";

/// The test server's league list. The floodgate league runs daily, so the
/// scheduler stays out of the tests; they send rounds.
const LEAGUES: &str = r#"
[[league]]
name = "floodgate-60-1F"
kind = "floodgate"
total_s = 60
byoyomi_s = 0
increment_s = 1
rules = "lishogi"
rated = true
every_min = 1440
cutoff_s = 5

[[league]]
name = "rapid"
kind = "challenge"
total_s = 600
byoyomi_s = 0
increment_s = 10
rules = "lishogi"
rated = false

[[league]]
name = "blitz"
kind = "challenge"
total_s = 30
byoyomi_s = 10
increment_s = 0
rules = "jcsa"
rated = true

[[league]]
name = "test"
kind = "test"
total_s = 60
byoyomi_s = 0
increment_s = 1
rules = "lishogi"
rated = false
"#;

struct TestServer {
    addr: std::net::SocketAddr,
    http: std::net::SocketAddr,
    server: Server,
    dir: PathBuf,
}

async fn server(test: &str) -> TestServer {
    let dir = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(format!("server-{test}"));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let cfg = Config {
        referee: Backend::Ffi,
        db_url: format!("sqlite://{}", dir.join("chu.db").display()),
        records_dir: dir.join("records"),
        leagues: league::parse(LEAGUES).unwrap(),
    };
    let server = Server::start(cfg).await.unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let s = server.clone();
    tokio::spawn(async move {
        loop {
            let (sock, _) = listener.accept().await.unwrap();
            sock.set_nodelay(true).unwrap();
            s.serve(sock);
        }
    });
    let http_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let http = http_listener.local_addr().unwrap();
    let router = server.router();
    tokio::spawn(async move { axum::serve(http_listener, router).await.unwrap() });
    TestServer { addr, http, server, dir }
}

struct Client {
    rd: BufReader<OwnedReadHalf>,
    wr: OwnedWriteHalf,
}

impl Client {
    async fn connect(ts: &TestServer) -> Client {
        let (rd, wr) = TcpStream::connect(ts.addr).await.unwrap().into_split();
        Client { rd: BufReader::new(rd), wr }
    }

    async fn login(ts: &TestServer, name: &str) -> Client {
        let mut c = Client::connect(ts).await;
        c.send(&format!("LOGIN {name} pw x1")).await;
        assert_eq!(c.recv().await, format!("LOGIN:{name} OK"));
        c
    }

    async fn send(&mut self, line: &str) {
        self.wr.write_all(format!("{line}\n").as_bytes()).await.unwrap();
    }

    /// Next line, or "<EOF>" if the server closed the connection.
    async fn recv(&mut self) -> String {
        let mut line = String::new();
        let n = tokio::time::timeout(Duration::from_secs(10), self.rd.read_line(&mut line))
            .await
            .expect("timed out waiting for the server")
            .unwrap_or(0);
        if n == 0 {
            return "<EOF>".into();
        }
        line.trim_end().to_owned()
    }

    /// Reads up to and including a line starting with `prefix`.
    async fn until(&mut self, prefix: &str) -> Vec<String> {
        let mut lines = Vec::new();
        loop {
            let l = self.recv().await;
            let done = l.starts_with(prefix) || l == "<EOF>";
            lines.push(l);
            if done {
                return lines;
            }
        }
    }
}

#[tokio::test]
async fn login_rules_and_second_login() {
    let ts = server("login").await;
    let mut a = Client::login(&ts, "alice").await;
    for bad in ["LOGIN alice wrong x1", "LOGIN bob pw", "LOGIN b@d pw x1", "LOGIN aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa pw x1"] {
        let mut c = Client::connect(&ts).await;
        c.send(bad).await;
        assert_eq!(c.recv().await, "LOGIN:incorrect", "{bad}");
    }
    // The same name again closes the first connection.
    let mut a2 = Client::login(&ts, "alice").await;
    assert_eq!(a.recv().await, "<EOF>");
    a2.send("%%WHO").await;
    assert_eq!(a2.until("##[WHO] +OK").await, ["##[WHO] alice connected", "##[WHO] +OK"]);
    a2.send("LOGOUT").await;
    assert_eq!(a2.recv().await, "LOGOUT:completed");
    assert_eq!(a2.recv().await, "<EOF>");
}

#[tokio::test]
async fn lobby_errors() {
    let ts = server("lobby").await;
    let mut a = Client::login(&ts, "alice").await;
    let sfen = "11k/12/12/12/12/12/12/12/12/12/12/K11 b - 1";
    for (line, err) in [
        // Only names in the league list; the old self-describing names are just unknown.
        ("%%GAME floodgate-600-10F *", "##[ERROR] unknown league floodgate-600-10F".to_owned()),
        ("%%GAME chu-test-60-1F *", "##[ERROR] unknown league chu-test-60-1F".into()),
        ("%%GAME chu-floodgate-60-1F *", "##[ERROR] unknown league chu-floodgate-60-1F".into()),
        ("%%GAME Test *", "##[ERROR] unknown league Test".into()),
        ("%%GAME floodgate-60-1F +", "##[ERROR] floodgate leagues take * only".into()),
        (&format!("%%GAME rapid + {sfen}"), "##[ERROR] a start SFEN is only allowed in test leagues".into()),
        (&format!("%%GAME floodgate-60-1F * {sfen}"), "##[ERROR] a start SFEN is only allowed in test leagues".into()),
        ("%%SHOW nosuchgame", "##[ERROR] no such game nosuchgame".into()),
    ] {
        a.send(line).await;
        assert_eq!(a.recv().await, err);
    }
}

#[tokio::test]
async fn challenge_league_pairs_the_first_two_whose_colours_fit() {
    let ts = server("challenge").await;
    let mut a = Client::login(&ts, "alice").await;
    let mut b = Client::login(&ts, "bob").await;
    let mut c = Client::login(&ts, "carol").await;
    // alice and bob both want sente: no pair. carol takes either colour and
    // pairs with alice, who queued first; bob keeps waiting.
    a.send("%%GAME blitz +").await;
    b.send("%%GAME blitz +").await;
    c.send("%%GAME blitz *").await;
    let sa = a.until("END Game_Summary").await;
    let sc = c.until("END Game_Summary").await;
    let id = sa.iter().find_map(|l| l.strip_prefix("Game_ID:")).unwrap().to_owned();
    assert!(id.starts_with("blitz+alice+carol+"), "{id}");
    assert!(sa.contains(&"Your_Turn:+".to_owned()) && sc.contains(&"Your_Turn:-".to_owned()));
    // The rules and the clock come from leagues.toml, not from the name.
    for line in ["Rules:jcsa", "Total_Time:30000", "Byoyomi:10000", "Increment:0"] {
        assert!(sa.contains(&line.to_owned()), "{line}: {sa:?}");
    }
    b.send("%%WHO").await;
    let who = b.until("##[WHO] +OK").await;
    assert!(who.contains(&"##[WHO] bob waiting blitz +".to_owned()), "{who:?}");
    a.send("AGREE").await;
    c.send("AGREE").await;
    a.recv().await;
    c.recv().await;
    c.send("%TORYO").await;
    a.until("#WIN").await;
    store::sync(&ts.server.store).await;
    let pool = store::open(&format!("sqlite://{}", ts.dir.join("chu.db").display())).await.unwrap();
    let row: (String, String, i64) =
        sqlx::query_as("SELECT league, rules, rated FROM games WHERE id = ?").bind(&id).fetch_one(&pool).await.unwrap();
    assert_eq!(row, ("blitz".into(), "jcsa".into(), 1));
    // A rated challenge league gets standings.
    let (_, _, page) = http_get(&ts, "/league/blitz").await;
    assert!(page.contains("/player/alice") && page.contains("/player/carol"), "{page}");
}

#[tokio::test]
async fn full_game_from_sfen_with_records() {
    let ts = server("game").await;
    let mut a = Client::login(&ts, "alice").await;
    let mut b = Client::login(&ts, "bob").await;
    a.send(&format!("%%GAME test + {SFEN}")).await;
    // Same game name, different SFEN: no match.
    b.send("%%GAME test -").await;
    b.send("%%WHO").await;
    let who = b.until("##[WHO] +OK").await;
    assert_eq!(who[0], "##[WHO] alice waiting test +");
    b.send(&format!("%%GAME test - {SFEN}")).await;

    let sa = a.until("END Game_Summary").await;
    let sb = b.until("END Game_Summary").await;
    let id = sa.iter().find_map(|l| l.strip_prefix("Game_ID:")).unwrap().to_owned();
    assert!(id.starts_with("test+alice+bob+"));
    assert!(sa.contains(&"Your_Turn:+".to_owned()) && sb.contains(&"Your_Turn:-".to_owned()));
    assert!(sa.contains(&format!("SFEN:{SFEN}")));
    a.send("AGREE").await;
    b.send("AGREE").await;
    assert_eq!(a.recv().await, format!("START:{id}"));
    assert_eq!(b.recv().await, format!("START:{id}"));

    let mut m = Client::login(&ts, "watcher").await;
    m.send("%%LIST").await;
    assert_eq!(m.until("##[LIST] +OK").await, [format!("##[LIST] {id}"), "##[LIST] +OK".into()]);
    m.send(&format!("%%MONITORON {id}")).await;
    assert_eq!(m.recv().await, format!("##[MONITORON][{id}] +OK"));

    a.send("+1f1a").await;
    let echo = a.recv().await;
    assert!(echo.starts_with("+1f1a,T"), "{echo}");
    assert_eq!(b.recv().await, echo);
    assert_eq!((a.recv().await, a.recv().await), ("#ROYALS_LOST".into(), "#WIN".into()));
    assert_eq!((b.recv().await, b.recv().await), ("#ROYALS_LOST".into(), "#LOSE".into()));
    assert_eq!(m.recv().await, format!("##[MONITOR][{id}] {echo}"));
    assert_eq!(m.recv().await, format!("##[MONITOR][{id}] #ROYALS_LOST"));

    // Back in the lobby: a new challenge pairs again.
    a.send("%%GAME test *").await;
    b.send("%%GAME test *").await;
    let id2 = a.until("Game_ID:").await.pop().unwrap();
    assert_ne!(id2, format!("Game_ID:{id}"));

    store::sync(&ts.server.store).await;
    let pool = store::open(&format!("sqlite://{}", ts.dir.join("chu.db").display())).await.unwrap();
    let row: (String, String, i64, String, String) =
        sqlx::query_as("SELECT result, reason, ply_count, initial_sfen, record_path FROM games WHERE id = ?")
            .bind(&id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!((row.0.as_str(), row.1.as_str(), row.2, row.3.as_str()), ("+", "#ROYALS_LOST", 1, SFEN));
    let rec = PathBuf::from(&row.4);
    assert!(rec.starts_with(ts.dir.join("records/test")));
    assert_eq!(std::fs::read_to_string(rec.join("moves.usi")).unwrap(), "1f1a\n");
    assert_eq!(std::fs::read_to_string(rec.join("positions.sfen")).unwrap().lines().count(), 2);
    let json: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(rec.join("record.json")).unwrap()).unwrap();
    assert_eq!(json["status"], "royalsLost");
    assert_eq!(json["winner"], "sente");
    assert_eq!(json["end_reason"], "royalslost");
    assert_eq!(json["rated"], false);
    let csa = std::fs::read_to_string(rec.join("game.csa")).unwrap();
    assert!(csa.contains(&echo) && csa.contains("#ROYALS_LOST") && !csa.contains("Your_Turn"));
}

#[tokio::test]
async fn reconnect_resumes_with_moves() {
    let ts = server("resume").await;
    let mut a = Client::login(&ts, "alice").await;
    let mut b = Client::login(&ts, "bob").await;
    a.send("%%GAME rapid +").await;
    b.send("%%GAME rapid -").await;
    a.until("END Game_Summary").await;
    b.until("END Game_Summary").await;
    a.send("AGREE").await;
    b.send("AGREE").await;
    a.recv().await;
    b.recv().await;
    a.send("+8i8h").await;
    a.recv().await;
    b.recv().await;
    drop(b);

    let mut b = Client::login(&ts, "bob").await;
    b.send("%%GAME rapid -").await;
    let summary = b.until("END Game_Summary").await;
    let moves: Vec<&String> = summary.iter().filter(|l| l.starts_with("MOVES:")).collect();
    assert_eq!(moves.len(), 1);
    assert!(moves[0].starts_with("MOVES:+8i8h,T"));
    assert!(summary.contains(&"To_Move:-".to_owned()));
    b.send("AGREE").await;
    assert!(b.recv().await.starts_with("START:"));
    b.send("-6c5e").await;
    assert!(b.recv().await.starts_with("-6c5e,T"));
    assert!(a.recv().await.starts_with("-6c5e,T"));
}

#[tokio::test]
async fn long_line_closes_connection() {
    let ts = server("longline").await;
    let mut a = Client::login(&ts, "alice").await;
    a.send(&"x".repeat(2000)).await;
    assert_eq!(a.recv().await, "<EOF>");
}

/// Two logged-in players in a started rapid game.
async fn started(ts: &TestServer) -> (Client, Client) {
    let mut a = Client::login(ts, "alice").await;
    let mut b = Client::login(ts, "bob").await;
    a.send("%%GAME rapid +").await;
    b.send("%%GAME rapid -").await;
    a.until("END Game_Summary").await;
    b.until("END Game_Summary").await;
    a.send("AGREE").await;
    b.send("AGREE").await;
    assert!(a.recv().await.starts_with("START:"));
    assert!(b.recv().await.starts_with("START:"));
    (a, b)
}

#[tokio::test]
async fn rate_limit_is_a_token_bucket() {
    let ts = server("bucket").await;
    let (mut a, mut b) = started(&ts).await;
    // A burst within the bucket is fine...
    a.wr.write_all("\n".repeat(450).as_bytes()).await.unwrap();
    a.send("+8i8h").await;
    assert!(a.recv().await.starts_with("+8i8h,T"));
    assert!(b.recv().await.starts_with("+8i8h,T"));
    b.send("-6c5e").await;
    a.recv().await;
    b.recv().await;
    // ...and it refills at 100 lines/s: alice has about 49 lines left, then
    // 150 more after 1.5 s.
    tokio::time::sleep(Duration::from_millis(1500)).await;
    a.wr.write_all("\n".repeat(180).as_bytes()).await.unwrap();
    a.send("+8h8g").await;
    assert!(a.recv().await.starts_with("+8h8g,T"));
    b.recv().await;
    // Emptying it in a game loses on #ILLEGAL_ACTION, then the connection closes.
    a.wr.write_all("\n".repeat(600).as_bytes()).await.unwrap();
    assert_eq!(a.until("<EOF>").await, ["#ILLEGAL_ACTION", "#LOSE", "<EOF>"]);
    assert_eq!((b.recv().await, b.recv().await), ("#ILLEGAL_ACTION".into(), "#WIN".into()));
}

#[tokio::test]
async fn long_line_in_game_is_illegal_action() {
    let ts = server("longline-game").await;
    let (mut a, mut b) = started(&ts).await;
    b.send(&"x".repeat(2000)).await;
    assert_eq!(b.until("<EOF>").await, ["#ILLEGAL_ACTION", "#LOSE", "<EOF>"]);
    assert_eq!((a.recv().await, a.recv().await), ("#ILLEGAL_ACTION".into(), "#WIN".into()));
}

/// Reads a client's Game_Summary (part of it may be in `seen` already) and
/// answers AGREE; returns (game id, sente?).
async fn agree(c: &mut Client, mut lines: Vec<String>) -> (String, bool) {
    if let Some(i) = lines.iter().position(|l| l == "BEGIN Game_Summary") {
        lines.drain(..i);
    } else {
        lines.clear();
    }
    if !lines.iter().any(|l| l == "END Game_Summary") {
        lines.extend(c.until("END Game_Summary").await);
    }
    let field = |k: &str| lines.iter().find_map(|l| l.strip_prefix(k)).unwrap().to_owned();
    c.send("AGREE").await;
    (field("Game_ID:"), field("Your_Turn:") == "+")
}

#[tokio::test]
async fn floodgate_round_pairs_the_pool_and_rates_the_games() {
    let ts = server("floodgate").await;
    let names = ["fa", "fb", "fc", "fd", "fe"];
    let mut cs = Vec::new();
    for n in names {
        let mut c = Client::login(&ts, n).await;
        c.send("%%GAME floodgate-60-1F *").await;
        cs.push(c);
    }
    // Syncs with the lobby: every %%GAME before has been handled.
    cs[0].send("%%WHO").await;
    let who = cs[0].until("##[WHO] +OK").await;
    assert_eq!(who.iter().filter(|l| l.ends_with("waiting floodgate-60-1F *")).count(), 5, "{who:?}");

    // Queued less than the cutoff (5 s) before the round: nobody plays.
    let league = "floodgate-60-1F".to_owned();
    let now = std::time::SystemTime::now();
    let cutoff = |t: std::time::SystemTime| t - Duration::from_secs(5);
    ts.server.lobby.send(LobbyMsg::Round { league: league.clone(), scheduled_at: now, cutoff: cutoff(now) }).unwrap();
    // Queued long enough: four play, one sits out.
    let later = now + Duration::from_secs(10);
    ts.server.lobby.send(LobbyMsg::Round { league, scheduled_at: later, cutoff: cutoff(later) }).unwrap();

    let mut playing = Vec::new();
    for (i, c) in cs.iter_mut().enumerate() {
        c.send("%%WHO").await;
        let who = c.until("##[WHO] +OK").await;
        let me = who.iter().find(|l| l.starts_with(&format!("##[WHO] {} ", names[i]))).unwrap();
        if me.contains(" playing ") {
            playing.push((i, who));
        }
    }
    assert_eq!(playing.len(), 4);
    // Every sente resigns at once.
    let mut sides = Vec::new();
    for (i, seen) in playing {
        let (_, sente) = agree(&mut cs[i], seen).await;
        sides.push((i, sente));
    }
    for &(i, sente) in &sides {
        let c = &mut cs[i];
        c.until("START:").await;
        if sente {
            c.send("%TORYO").await;
        }
    }
    for &(i, sente) in &sides {
        let lines = cs[i].until("#RESIGN").await;
        assert_eq!(lines.last().unwrap(), "#RESIGN");
        assert_eq!(cs[i].recv().await, if sente { "#LOSE" } else { "#WIN" });
    }
    let playing: Vec<usize> = sides.iter().map(|s| s.0).collect();
    store::sync(&ts.server.store).await;

    let pool = store::open(&format!("sqlite://{}", ts.dir.join("chu.db").display())).await.unwrap();
    let rounds: Vec<(String, String, Option<String>)> =
        sqlx::query_as("SELECT pool_json, paired_json, sat_out FROM rounds ORDER BY scheduled_at").fetch_all(&pool).await.unwrap();
    assert_eq!(rounds.len(), 2);
    assert_eq!(rounds[0].0, "[]");
    let pairs: Vec<[String; 3]> = serde_json::from_str(&rounds[1].1).unwrap();
    assert_eq!(pairs.len(), 2);
    let sat_out = rounds[1].2.clone().unwrap();
    assert!(!playing.iter().any(|&i| names[i] == sat_out));

    let ratings: Vec<(String, f64, i64)> =
        sqlx::query_as("SELECT player, rating, games FROM ratings WHERE league = 'floodgate-60-1F' ORDER BY player")
            .fetch_all(&pool)
            .await
            .unwrap();
    assert_eq!(ratings.len(), 4);
    assert!(ratings.iter().all(|r| r.2 == 1));
    let mean = ratings.iter().map(|r| r.1).sum::<f64>() / 4.0;
    assert!((mean - 1500.0).abs() < 1e-9);
    for [sente, gote, _] in &pairs {
        let r = |n: &str| ratings.iter().find(|x| x.0 == n).unwrap().1;
        assert!(r(gote) > r(sente));
    }
    let (history,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM rating_history").fetch_one(&pool).await.unwrap();
    assert_eq!(history, 2 + 4, "a refit after each game: 2 players, then 4");
}

/// GET over HTTP/1.1, `Connection: close`, plus `extra` header lines:
/// (status, head, body).
async fn http_raw(ts: &TestServer, path: &str, extra: &str) -> (u16, String, String) {
    let mut sock = TcpStream::connect(ts.http).await.unwrap();
    let req = format!("GET {path} HTTP/1.1\r\nHost: test\r\n{extra}Connection: close\r\n\r\n");
    sock.write_all(req.as_bytes()).await.unwrap();
    let mut raw = Vec::new();
    tokio::time::timeout(Duration::from_secs(10), tokio::io::AsyncReadExt::read_to_end(&mut sock, &mut raw))
        .await
        .expect("HTTP response")
        .unwrap();
    let raw = String::from_utf8_lossy(&raw).into_owned();
    let (head, body) = raw.split_once("\r\n\r\n").unwrap();
    let status = head.split(' ').nth(1).unwrap().parse().unwrap();
    (status, head.to_owned(), body.to_owned())
}

/// GET in English: (status, content type, body).
async fn http_get(ts: &TestServer, path: &str) -> (u16, String, String) {
    let (status, head, body) = http_raw(ts, path, "Cookie: lang=en\r\n").await;
    let kind = head
        .lines()
        .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-type: ").map(str::to_owned))
        .unwrap_or_default();
    (status, kind, body)
}

/// An open SSE stream: yields (event, data).
struct Sse(BufReader<TcpStream>);

impl Sse {
    async fn open(ts: &TestServer, path: &str) -> Sse {
        let mut sock = TcpStream::connect(ts.http).await.unwrap();
        let req = format!("GET {path} HTTP/1.1\r\nHost: test\r\nAccept: text/event-stream\r\n\r\n");
        sock.write_all(req.as_bytes()).await.unwrap();
        Sse(BufReader::new(sock))
    }

    async fn next(&mut self) -> (String, serde_json::Value) {
        let mut event = String::new();
        loop {
            let mut line = String::new();
            let n = tokio::time::timeout(Duration::from_secs(10), self.0.read_line(&mut line)).await.expect("SSE event").unwrap();
            assert!(n > 0, "SSE stream closed");
            let line = line.trim_end();
            if let Some(e) = line.strip_prefix("event: ") {
                event = e.to_owned();
            } else if let Some(d) = line.strip_prefix("data: ") {
                if !event.is_empty() {
                    return (event, serde_json::from_str(d).unwrap_or(serde_json::Value::String(d.to_owned())));
                }
            }
        }
    }
}

#[tokio::test]
async fn web_pages_records_api_and_live_stream() {
    let ts = server("web").await;
    let (mut a, mut b) = started(&ts).await;
    let snap = {
        let mut w = Client::login(&ts, "watcher").await;
        w.send("%%LIST").await;
        w.until("##[LIST] +OK").await
    };
    let id = snap[0].strip_prefix("##[LIST] ").unwrap().to_owned();

    // The live stream: the whole state first, then each move, then the end.
    let mut sse = Sse::open(&ts, &format!("/game/{id}/events")).await;
    let (ev, state) = sse.next().await;
    assert_eq!(ev, "state");
    assert_eq!((state["started"].as_bool(), state["moves"].as_array().map(Vec::len)), (Some(true), Some(0)));
    assert_eq!(state["sente"], "alice");
    let (status, _, page) = http_get(&ts, &format!("/game/{id}")).await;
    assert_eq!(status, 200);
    assert!(page.contains("\"live\":true") && page.contains("/static/board.js") && page.contains("Remaining "), "{page}");
    let (status_ja, _, live_ja) = http_raw(&ts, &format!("/game/{id}"), "").await;
    assert_eq!(status_ja, 200);
    assert!(live_ja.contains("残り時間 "), "{live_ja}");

    a.send("+8i8h").await;
    a.recv().await;
    b.recv().await;
    let (ev, mv) = sse.next().await;
    assert_eq!(ev, "move");
    assert_eq!((mv["ply"].as_u64(), mv["usi"].as_str(), mv["side"].as_str()), (Some(1), Some("8i8h"), Some("b")));
    assert!(mv["sfen"].as_str().unwrap().contains(" w "), "{mv}");
    // 600 s + 10 s Fischer: sente gained the increment, gote untouched.
    assert!(mv["remaining_ms"][0].as_u64().unwrap() > 600_000 && mv["remaining_ms"][1] == 600_000, "{mv}");

    // Games in progress, on the index (with the league) and the league page
    // and their HTMX fragments: one ply played, gote to move.
    store::sync(&ts.server.store).await;
    let row = format!(r#"<td class="num">1</td><td class="wide">☖ bob</td><td><a href="/game/{id}">watch</a>"#);
    for path in ["/", "/live", "/league/rapid", "/league/rapid/live"] {
        let (status, _, body) = http_get(&ts, path).await;
        assert_eq!(status, 200, "{path}");
        assert!(body.contains("Games in progress") && body.contains(&row), "{path}: {body}");
        let league_cell = r#"<td class="wide"><a href="/league/rapid">rapid</a></td>"#;
        assert_eq!(body.contains(league_cell), !path.starts_with("/league"), "{path}: {body}");
    }
    let (_, _, other) = http_get(&ts, "/league/blitz/live").await;
    assert!(other.contains("None right now.") && !other.contains(&id), "{other}");
    b.send("%TORYO").await;
    let (ev, end) = sse.next().await;
    assert_eq!(ev, "end");
    assert_eq!((end["reason"].as_str(), end["winner"].as_str()), (Some("#RESIGN"), Some("sente")));
    b.until("#LOSE").await;
    store::sync(&ts.server.store).await;

    // The same game from the database (English cookie and Japanese default).
    let (status, _, page) = http_get(&ts, &format!("/game/{id}")).await;
    assert_eq!(status, 200);
    assert!(page.contains("1–0 resign after 1 plies"), "{page}");
    assert!(page.contains("Used ") && page.contains("data-usi=\"8i8h\"") && page.contains(" sec"), "{page}");
    let (status, _, page_ja) = http_raw(&ts, &format!("/game/{id}"), "").await;
    assert_eq!(status, 200);
    assert!(page_ja.contains("消費時間 ") && page_ja.contains("▲8八歩兵") && page_ja.contains("秒"), "{page_ja}");
    let (status, kind, json) = http_get(&ts, "/api/games?league=rapid").await;
    assert_eq!((status, kind.as_str()), (200, "application/json"));
    let games: serde_json::Value = serde_json::from_str(&json).unwrap();
    assert_eq!(games.as_array().unwrap().len(), 1);
    let g = &games[0];
    assert_eq!((g["id"].as_str(), g["winner"].as_str(), g["rated"].as_bool()), (Some(id.as_str()), Some("alice"), Some(false)));
    let ended = g["ended_at"].as_str().unwrap();
    let (_, _, none) = http_get(&ts, &format!("/api/games?since={ended}")).await;
    assert_eq!(none, "[]");

    // The record files behind the page's download links.
    let record = g["record"].as_str().unwrap();
    assert!(page.contains(&format!("{record}game.csa")), "{page}");
    let (status, kind, rec) = http_get(&ts, &format!("{record}record.json")).await;
    assert_eq!((status, kind.as_str()), (200, "application/json"));
    let rec: serde_json::Value = serde_json::from_str(&rec).unwrap();
    assert_eq!(rec["moves_usi"], serde_json::json!(["8i8h"]));
    let (status, _, usi) = http_get(&ts, &format!("{record}moves.usi")).await;
    assert_eq!((status, usi.as_str()), (200, "8i8h\n"));
    let (status, _, listing) = http_get(&ts, "/records/").await;
    assert!(status == 200 && listing.contains("rapid/"), "{listing}");
    for bad in ["/records/../chu.db", "/records/%2e%2e/chu.db", "/records/rapid/../../chu.db"] {
        assert_eq!(http_get(&ts, bad).await.0, 404, "{bad}");
    }

    // The other pages.
    for (path, want) in [
        ("/", "rapid"),
        ("/league/rapid", "alice"),
        ("/league/rapid/standings", "hx-get"),
        ("/league/rapid/live", "None right now."),
        ("/league/floodgate-60-1F/live", "Next round: "),
        ("/league/floodgate-60-1F", "a round every 1440 min"),
        ("/league/blitz", "30 s + 10 s byoyomi · on demand, JCSA rules"),
        ("/player/alice", "bob"),
        ("/live", "Online"),
        ("/news", "Bot developer documentation"),
        ("/leagues", "Time control"),
        ("/online", "Online"),
        ("/games", "Games in progress"),
        ("/results", "Results"),
        ("/standings", "Standings"),
    ] {
        let (status, _, body) = http_get(&ts, path).await;
        assert_eq!(status, 200, "{path}");
        assert!(body.contains(want), "{path}: {body}");
    }
    // The combined rating chart is gone.
    for path in [
        "/league/nope-1-1",
        "/game/nope",
        "/player/nobody",
        "/records/nope",
        "/static/nope.js",
        "/league/rapid/rating.svg",
        "/nope",
    ] {
        assert_eq!(http_get(&ts, path).await.0, 404, "{path}");
    }
    // A finished game's stream says so at once.
    let (ev, _) = Sse::open(&ts, &format!("/game/{id}/events")).await.next().await;
    assert_eq!(ev, "gone");
}

#[tokio::test]
async fn web_language_default_and_switcher() {
    let ts = server("weblang").await;
    // First-time visitors get Japanese, with a switcher back to the same page.
    let (status, _, body) = http_raw(&ts, "/", "").await;
    assert_eq!(status, 200);
    assert!(body.contains("オンライン") && body.contains("/lang/en?next=/"), "{body}");
    // The switcher sets a cookie and redirects to the same page.
    let (status, head, _) = http_raw(&ts, "/lang/en?next=/news", "").await;
    assert_eq!(status, 303);
    let head = head.to_ascii_lowercase();
    assert!(head.contains("location: /news"), "{head}");
    assert!(head.contains("set-cookie: lang=en; path=/"), "{head}");
    // Unknown languages 404; off-site redirects fall back to `/`.
    assert_eq!(http_raw(&ts, "/lang/fr?next=/news", "").await.0, 404);
    for bad in ["https://evil.example/", "//evil.example/"] {
        let (status, head, _) = http_raw(&ts, &format!("/lang/en?next={bad}"), "").await;
        assert_eq!(status, 303, "{bad}");
        assert!(head.to_ascii_lowercase().contains("location: /\r\n"), "{bad}: {head}");
    }
}

#[tokio::test]
async fn game_viewer_routes_assets_and_links() {
    let ts = server("viewers").await;
    let (mut a, mut b) = started(&ts).await;
    let snap = {
        let mut w = Client::login(&ts, "watcher").await;
        w.send("%%LIST").await;
        w.until("##[LIST] +OK").await
    };
    let id = snap[0].strip_prefix("##[LIST] ").unwrap().to_owned();

    // Live game serves the wooden/chess viewer directly at /game/{id}.
    let (st, _, live_page) = http_get(&ts, &format!("/game/{id}")).await;
    assert_eq!(st, 200);
    assert!(
        live_page.contains("/static/viewer-b.js")
            && live_page.contains("/static/pieces-chess.js")
            && live_page.contains("/static/viewer-b.css")
            && !live_page.contains("id=\"viewer-switch\""),
        "{live_page}"
    );

    // Play a move and finish the game.
    a.send("+8i8h").await;
    a.recv().await;
    b.recv().await;
    b.send("%TORYO").await;
    b.until("#LOSE").await;
    store::sync(&ts.server.store).await;

    // Listings show a single consolidated View / 見る link pointing to /game/{id}.
    let view_en = format!(r#"<a href="/game/{id}">view</a>"#);
    let view_ja = format!(r#"<a href="/game/{id}">見る</a>"#);
    for path in ["/", "/results", "/league/rapid", "/player/alice"] {
        let (st_en, _, body_en) = http_get(&ts, path).await;
        assert_eq!(st_en, 200, "{path}");
        assert!(body_en.contains(&view_en) && !body_en.contains("View A") && !body_en.contains("View B"), "{path}: {body_en}");
        let (st_ja, _, body_ja) = http_raw(&ts, path, "").await;
        assert_eq!(st_ja, 200, "{path} ja");
        assert!(body_ja.contains(&view_ja) && !body_ja.contains("見るA") && !body_ja.contains("見るB"), "{path} ja: {body_ja}");
    }

    // Finished game at /game/{id} (and legacy ?viewer=b&ply=0) serves the viewer cleanly.
    let (st, _, body) = http_get(&ts, &format!("/game/{id}?ply=0")).await;
    assert_eq!(st, 200);
    assert!(
        body.contains("\"initial_ply\":0")
            && body.contains("viewer-b")
            && body.contains("id=\"btn-play\"")
            && body.contains("/static/pieces-chess.js")
            && body.contains("data-piece-style=\"chess\"")
            && !body.contains("id=\"viewer-switch\""),
        "{body}"
    );
    let (st_legacy, _, body_legacy) = http_get(&ts, &format!("/game/{id}?viewer=b&ply=1")).await;
    assert_eq!(st_legacy, 200);
    assert!(body_legacy.contains("\"initial_ply\":1"), "{body_legacy}");

    let (st_js, kind_js, _) = http_get(&ts, "/static/viewer-b.js").await;
    assert_eq!((st_js, kind_js.as_str()), (200, "text/javascript; charset=utf-8"));
    let (st_ch, kind_ch, _) = http_get(&ts, "/static/pieces-chess.js").await;
    assert_eq!((st_ch, kind_ch.as_str()), (200, "text/javascript; charset=utf-8"));
    let (st_css, kind_css, _) = http_get(&ts, "/static/viewer-b.css").await;
    assert_eq!((st_css, kind_css.as_str()), (200, "text/css; charset=utf-8"));
}
