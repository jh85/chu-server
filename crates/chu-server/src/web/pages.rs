//! Page markup (maud). Every page is usable without JavaScript; the board,
//! the live updates and the HTMX refreshes are additions on top.
//!
//! Public page functions take the UI language first; private helpers take it
//! last.

use std::collections::BTreeMap;
use std::time::Duration;

use axum::http::StatusCode;
use maud::{html, Markup, PreEscaped, DOCTYPE};

use super::i18n::{self, Lang};
use super::news;
use super::{GameRow, HeadToHead, LeagueInfo, LiveRow, MoveRow, Standing, Viewer};
use crate::game::LiveState;
use crate::lobby::LobbySnapshot;
use crate::rating::PUBLISH_AFTER;
use crate::league::{Kind, LeagueConfig, RuleSet};
use crate::util::Utc;

pub struct RoundLine {
    pub at: String,
    pub pool: Vec<String>,
    /// sente, gote, game id
    pub pairs: Vec<[String; 3]>,
    pub sat_out: Option<String>,
}

fn layout(title: &str, lang: Lang, path: &str, body: Markup) -> Markup {
    layout_with_head(title, lang, path, html! {}, body)
}

fn layout_with_head(title: &str, lang: Lang, path: &str, extra_head: Markup, body: Markup) -> Markup {
    let t = lang.strings();
    let next = i18n::encode_next(path);
    let ja = lang == Lang::Ja;
    html! {
        (DOCTYPE)
        html lang=(lang.code()) {
            head {
                meta charset="utf-8";
                meta name="viewport" content="width=device-width, initial-scale=1";
                title { (title) " · " (t.site_tag) }
                link rel="stylesheet" href="/static/style.css";
                (extra_head)
                script src="/static/htmx.min.js" defer {}
            }
            body {
                header.top {
                    a.brand href="/" { "中将棋 chu shogi" }
                    nav {
                        a href="/" { (t.nav_leagues) }
                        a href="/news" { (t.nav_news) }
                        a href="/records/" { (t.nav_records) }
                        a href="/api/games?limit=50" { "API" }
                    }
                    nav.lang {
                        a.on[ja] href=(format!("/lang/ja?next={next}")) { "日本語" }
                        a.on[!ja] href=(format!("/lang/en?next={next}")) { "English" }
                    }
                }
                main { (body) }
                footer { (t.footer_times) " " a href="https://github.com/jh85/chushogi" { "chushogi" } }
            }
        }
    }
}

pub fn error_page(code: StatusCode, msg: &str) -> Markup {
    // Errors render without request context, so in the default language.
    let lang = Lang::default();
    let t = lang.strings();
    layout(code.canonical_reason().unwrap_or("Error"), lang, "/", html! {
        h1 { (code.as_u16()) " " (code.canonical_reason().unwrap_or("")) }
        p { (msg) }
        p { a href="/" { (t.back_link) } }
    })
}

/// `2026-11-07T18:00:00.002Z` → `2026-11-08 03:00`: the site records UTC
/// but displays JST (UTC+9, no DST), the footer says so.
pub fn when(iso: &str) -> String {
    if let Some(t) = Utc::parse_iso(iso) {
        let jst = Utc::from(t + Duration::from_secs(9 * 3600));
        return format!("{:04}-{:02}-{:02} {:02}:{:02}", jst.year, jst.month, jst.day, jst.hour, jst.min);
    }
    iso.get(..16).unwrap_or(iso).replace('T', " ")
}

/// `when` for table cells: the year is dropped on phones.
fn stamp(iso: &str) -> Markup {
    let t = when(iso);
    match t.split_at_checked(5) {
        Some((year, rest)) if year.ends_with('-') => html! { span.yr { (year) } (rest) },
        _ => html! { (t) },
    }
}

/// `600 s + 10 s Fischer`, from `leagues.toml`; a league no longer listed
/// there has only its games left.
fn time_control(cfg: Option<&LeagueConfig>, lang: Lang) -> String {
    match cfg {
        None => lang.strings().not_listed.into(),
        Some(c) => i18n::time_control_text(lang, c.total_s, c.byoyomi_s, c.increment_s),
    }
}

/// How a league pairs: `every 30 min`, `on demand`, `test`.
fn pairing_text(cfg: Option<&LeagueConfig>, lang: Lang) -> String {
    let t = lang.strings();
    let Some(c) = cfg else { return "–".into() };
    let mut s = match (c.kind, c.schedule()) {
        (_, Some(x)) => i18n::every_min(lang, x.every_min),
        (Kind::Test, _) => t.test_on_demand.into(),
        _ => t.on_demand.into(),
    };
    if !c.rated {
        s.push_str(t.unrated_suffix);
    }
    if c.rules == RuleSet::Jcsa {
        s.push_str(t.jcsa_suffix);
    }
    s
}

/// `#ROYALS_LOST` → `royals lost` (or `突き落とし`).
fn reason_text(r: &str, lang: Lang) -> String {
    if lang == Lang::En {
        return r.trim_start_matches('#').to_lowercase().replace('_', " ");
    }
    let ja = match r.trim_start_matches('#') {
        "RESIGN" => "投了",
        "TIME_UP" => "時間切れ",
        "ILLEGAL_MOVE" => "反則",
        "ILLEGAL_ACTION" => "規定違反",
        "ROYALS_LOST" => "突き落とし",
        "BARE_KING" => "裸玉",
        "STALEMATE" => "ステイルメイト",
        "CHECKMATE" => "詰み",
        "INSUFFICIENT" => "駒不足",
        "SENNICHITE" => "千日手",
        "OUTE_SENNICHITE" => "連続王手の千日手",
        "MAX_MOVES" => "手数上限",
        "CHUDAN" => "中断",
        other => return other.to_lowercase().replace('_', " "),
    };
    ja.into()
}

fn score(result: Option<&str>, lang: Lang) -> &'static str {
    match result {
        Some("+") => "1–0",
        Some("-") => "0–1",
        Some("=") => "½–½",
        Some(_) => match lang {
            Lang::En => "void",
            Lang::Ja => "無効",
        },
        None => match lang {
            Lang::En => "unfinished",
            Lang::Ja => "未終了",
        },
    }
}

fn player_link(name: &str) -> Markup {
    html! { a href=(format!("/player/{name}")) { (name) } }
}

fn game_link(id: &str, text: &str) -> Markup {
    html! { a href=(format!("/game/{id}")) { (text) } }
}

fn view_links(id: &str, lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        span.view-links {
            a href=(format!("/game/{id}")) { (t.view_a) }
            " "
            a href=(format!("/game/{id}?viewer=b")) { (t.view_b) }
        }
    }
}

fn game_url(id: &str, viewer: Viewer, ply: Option<usize>) -> String {
    match (viewer, ply) {
        (Viewer::A, None) => format!("/game/{id}"),
        (Viewer::A, Some(p)) => format!("/game/{id}?ply={p}"),
        (Viewer::B, None) => format!("/game/{id}?viewer=b"),
        (Viewer::B, Some(p)) => format!("/game/{id}?viewer=b&ply={p}"),
    }
}

fn viewer_switcher(id: &str, viewer: Viewer, ply: Option<usize>, lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        span.viewer-switch {
            @if viewer == Viewer::A {
                span.vs-on { (t.viewer_a) }
                a #viewer-switch href=(game_url(id, Viewer::B, ply)) { (t.viewer_b) }
            } @else {
                a #viewer-switch href=(game_url(id, Viewer::A, ply)) { (t.viewer_a) }
                span.vs-on { (t.viewer_b) }
            }
        }
    }
}

/// JSON inside `<script type="application/json">`.
fn json_script(id: &str, v: &serde_json::Value) -> Markup {
    let s = v.to_string().replace("</", "<\\/");
    html! { script type="application/json" id=(id) { (PreEscaped(s)) } }
}

fn results_table(games: &[GameRow], show_league: bool, lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        div.scroll {
            table.results {
                thead { tr {
                    th { (t.th_ended) } @if show_league { th.wide { (t.th_league) } }
                    th { (t.th_sente) } th { (t.th_result) } th { (t.th_gote) } th.num.wide { (t.th_plies) } th.wide {}
                } }
                tbody {
                    @for g in games {
                        tr {
                            td.time { @if let Some(e) = &g.ended_at { (stamp(e)) } }
                            @if show_league { td.wide { a href=(format!("/league/{}", g.league)) { (g.league) } } }
                            td { (player_link(&g.sente)) }
                            td { (game_link(&g.id, score(g.result.as_deref(), lang))) " " span.muted.wide { (g.reason.as_deref().map(|r| reason_text(r, lang)).unwrap_or_default()) } }
                            td { (player_link(&g.gote)) }
                            td.num.wide { (g.ply_count) }
                            td.wide { (view_links(&g.id, lang)) }
                        }
                    }
                }
            }
        }
    }
}

fn live_table(rows: &[LiveRow], show_league: bool, lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        div.scroll {
            table.live {
                thead { tr {
                    th { (t.th_started) } @if show_league { th.wide { (t.th_league) } }
                    th { (t.th_sente) } th { (t.th_gote) } th.num { (t.th_plies) } th.wide { (t.th_to_move) } th {}
                } }
                tbody {
                    @for g in rows {
                        tr {
                            td.time { @if !g.started_at.is_empty() { (stamp(&g.started_at)) } }
                            @if show_league { td.wide { a href=(format!("/league/{}", g.league)) { (g.league) } } }
                            td { (player_link(&g.sente)) }
                            td { (player_link(&g.gote)) }
                            td.num { (g.plies) }
                            td.wide { @if g.sente_to_move { "☗ " (g.sente) } @else { "☖ " (g.gote) } }
                            td {
                                (game_link(&g.id, t.watch))
                                " "
                                a.viewer-b-badge href=(format!("/game/{}?viewer=b", g.id)) title=(t.watch_b_title) { (t.watch_b) }
                            }
                        }
                    }
                }
            }
        }
    }
}

fn next_round_line(next: Option<&(String, String)>, show_league: bool, lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        @if let Some((at, league)) = next {
            p.muted.small {
                (t.next_round) (when(at))
                @if show_league { " (" a href=(format!("/league/{league}")) { (league) } ")" }
            }
        }
    }
}

/// Games in progress, and when the next round starts (time, league).
fn live_games(rows: &[LiveRow], show_league: bool, next: Option<&(String, String)>, lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        h2 { (t.live) }
        @if rows.is_empty() {
            p.muted { (t.none_live) }
        } @else {
            (live_table(rows, show_league, lang))
        }
        (next_round_line(next, show_league, lang))
    }
}

/// The league page's games in progress; HTMX refreshes it.
pub fn league_live(lang: Lang, league: &str, rows: &[LiveRow], next: Option<&(String, String)>) -> Markup {
    html! {
        section #live hx-get=(format!("/league/{league}/live")) hx-trigger="every 10s" hx-swap="outerHTML" {
            (live_games(rows, false, next, lang))
        }
    }
}

/// The Online preview: the first few players, with a count when capped.
fn online_preview(snap: &LobbySnapshot, lang: Lang) -> Markup {
    let t = lang.strings();
    const SHOWN: usize = 8;
    html! {
        @if snap.players.is_empty() {
            p.muted { (t.nobody) }
        } @else {
            ul.plain {
                @for (name, state) in snap.players.iter().take(SHOWN) {
                    li { (player_link(name)) " " span.muted { (state.split(' ').next().unwrap_or("")) } }
                }
            }
            @if snap.players.len() > SHOWN {
                p.muted.small { (i18n::online_capped(lang, SHOWN, snap.players.len())) }
            }
        }
    }
}

/// The index's online players and games in progress as preview cards; HTMX
/// refreshes both.
pub fn live(lang: Lang, snap: &LobbySnapshot, rows: &[LiveRow], next: Option<&(String, String)>) -> Markup {
    let t = lang.strings();
    html! {
        section #live hx-get="/live" hx-trigger="every 10s" hx-swap="outerHTML" {
            section.preview-card {
                div.preview-head {
                    h2 { a href="/online" { (t.online) } }
                    a.view-all href="/online" { (t.view_all) }
                }
                (online_preview(snap, lang))
            }
            section.preview-card {
                div.preview-head {
                    h2 { a href="/games" { (t.live) } }
                    a.view-all href="/games" { (t.view_all) }
                }
                @if rows.is_empty() {
                    p.muted { (t.none_live) }
                } @else {
                    (live_table(rows, true, lang))
                }
                (next_round_line(next, true, lang))
            }
        }
    }
}

/// The latest two news items, shortened.
fn news_preview(lang: Lang) -> Markup {
    html! {
        @for item in news::all().iter().take(2) {
            article.news-item {
                p.news-head {
                    span.muted { (item.date) } " "
                    a href=(format!("/news#{}", item.slug)) { (item.title(lang)) }
                }
                p { (snippet(item.body(lang), 160)) }
            }
        }
    }
}

/// The first `n` characters, with `…` when shortened.
fn snippet(s: &str, n: usize) -> String {
    if s.chars().count() <= n {
        return s.to_owned();
    }
    let mut out: String = s.chars().take(n).collect();
    out.push('…');
    out
}

/// The top three of every league that has any standings.
fn standings_preview(tables: &[(String, Vec<Standing>)], lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        @if tables.is_empty() {
            p.muted { (t.no_rated) }
        }
        @for (name, table) in tables {
            h3 { a href=(format!("/league/{name}")) { (name) } }
            div.scroll {
                table.mini {
                    thead { tr { th.num { (t.th_rank) } th { (t.th_player) } th.num { (t.th_rating) } } }
                    tbody {
                        @for (i, s) in table.iter().take(3).enumerate() {
                            tr {
                                td.num { (i + 1) }
                                td { (player_link(&s.player)) }
                                td.num {
                                    @match s.rating {
                                        Some(r) => { (format!("{r:.0}")) }
                                        None => { "–" }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

pub fn index(
    lang: Lang,
    leagues: &[LeagueInfo],
    snap: &LobbySnapshot,
    live_rows: &[LiveRow],
    next: Option<&(String, String)>,
    recent: &[GameRow],
    tables: &[(String, Vec<Standing>)],
) -> Markup {
    let t = lang.strings();
    layout(t.leagues, lang, "/", html! {
        h1 { (t.home_title) }
        section.preview-card {
            div.preview-head {
                h2 { a href="/news" { (t.news) } }
                a.view-all href="/news" { (t.view_all) }
            }
            (news_preview(lang))
        }
        section.preview-card {
            div.preview-head {
                h2 { a href="/leagues" { (t.leagues) } }
                a.view-all href="/leagues" { (t.view_all) }
            }
            div.scroll {
                table {
                    thead { tr { th { (t.th_league) } th { (t.th_schedule) } th { (t.th_next) } } }
                    tbody {
                        @for l in leagues {
                            tr {
                                td { a href=(format!("/league/{}", l.name)) { (l.name) } }
                                td { (pairing_text(l.config.as_ref(), lang)) }
                                td.time { @if let Some(x) = l.next_round() { (stamp(&x)) } @else { "–" } }
                            }
                        }
                    }
                }
            }
        }
        (live(lang, snap, live_rows, next))
        section.preview-card {
            div.preview-head {
                h2 { a href="/results" { (t.results) } }
                a.view-all href="/results" { (t.view_all) }
            }
            (results_table(recent, true, lang))
        }
        section.preview-card {
            div.preview-head {
                h2 { a href="/standings" { (t.standings) } }
                a.view-all href="/standings" { (t.view_all) }
            }
            (standings_preview(tables, lang))
        }
    })
}

fn standings_table(table: &[Standing], lang: Lang) -> Markup {
    let t = lang.strings();
    html! {
        table.standings {
            thead { tr {
                th.num { (t.th_rank) } th { (t.th_player) } th.num { (t.th_rating) } th.num { (t.th_games) }
                th.num { (t.th_w) } th.num { (t.th_d) } th.num { (t.th_l) } th.wide { (t.th_last) }
            } }
            tbody {
                @for (i, s) in table.iter().enumerate() {
                    tr.provisional[!s.published()] {
                        td.num { (i + 1) }
                        td { (player_link(&s.player)) }
                        td.num {
                            @match s.rating {
                                Some(r) => { (format!("{r:.0}")) @if !s.published() { abbr title=(i18n::prov_title(lang, PUBLISH_AFTER)) { "?" } } }
                                None => { "–" }
                            }
                        }
                        td.num { (s.rated_games) }
                        td.num { (s.wins) } td.num { (s.draws) } td.num { (s.losses) }
                        td.time.wide { @if let Some(x) = &s.last_played { (stamp(x)) } }
                    }
                }
            }
        }
        p.muted.small { (i18n::standings_note(lang, PUBLISH_AFTER)) }
    }
}

pub fn standings(lang: Lang, league: &str, table: &[Standing]) -> Markup {
    html! {
        div #standings.scroll hx-get=(format!("/league/{league}/standings")) hx-trigger="every 30s" hx-swap="outerHTML" {
            (standings_table(table, lang))
        }
    }
}

#[allow(clippy::too_many_arguments)]
pub fn league(
    lang: Lang,
    name: &str,
    cfg: Option<&LeagueConfig>,
    table: &[Standing],
    recent: &[GameRow],
    rounds: &[RoundLine],
    n_rounds: i64,
    live: &[LiveRow],
    next: Option<&(String, String)>,
) -> Markup {
    let t = lang.strings();
    layout(name, lang, &format!("/league/{name}"), html! {
        h1 { (name) }
        p.meta {
            (time_control(cfg, lang))
            @if let Some(s) = cfg.and_then(LeagueConfig::schedule) {
                " · " (i18n::every_round(lang, s.every_min, s.cutoff_s))
            } @else if cfg.is_some() {
                " · " (pairing_text(cfg, lang))
            }
            " · " a href=(format!("/api/games?league={name}")) { "JSON" }
        }
        (league_live(lang, name, live, next))
        h2 { (t.standings) }
        (standings(lang, name, table))
        h2 { (t.results) }
        (results_table(recent, false, lang))
        @if n_rounds > 0 {
            h2 { (t.rounds) }
            p.muted.small { (i18n::rounds_sub(lang, n_rounds)) }
            div.scroll {
                table {
                    thead { tr { th { (t.th_round) } th.num.wide { (t.th_queued) } th { (t.th_pairings) } th { (t.th_sat_out) } } }
                    tbody {
                        @for r in rounds {
                            tr {
                                td.time { (stamp(&r.at)) }
                                td.num.wide { (r.pool.len()) }
                                td { @for (i, [s, g, id]) in r.pairs.iter().enumerate() {
                                    @if i > 0 { br; } (game_link(id, &format!("{s} vs {g}")))
                                } }
                                td { (r.sat_out.as_deref().unwrap_or("–")) }
                            }
                        }
                    }
                }
            }
        }
    })
}

const RANKS_JA: [&str; 12] = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];

fn ja_piece_name(code: char, promoted: bool) -> Option<&'static str> {
    if promoted {
        match code {
            'p' => Some("と金"),
            'l' => Some("白駒"),
            'i' => Some("酔象"),
            'a' => Some("鯨鯢"),
            'm' => Some("奔猪"),
            'v' => Some("飛牛"),
            'c' => Some("横行"),
            's' => Some("竪行"),
            'f' => Some("角行"),
            't' => Some("飛鹿"),
            'g' => Some("飛車"),
            'b' => Some("龍馬"),
            'r' => Some("龍王"),
            'h' => Some("角鷹"),
            'd' => Some("飛鷲"),
            'o' => Some("獅子"),
            'x' => Some("奔王"),
            'e' => Some("太子"),
            _ => None,
        }
    } else {
        match code {
            'p' => Some("歩兵"),
            'l' => Some("香車"),
            'i' => Some("仲人"),
            'a' => Some("反車"),
            'm' => Some("横行"),
            'v' => Some("竪行"),
            'c' => Some("銅将"),
            's' => Some("銀将"),
            'f' => Some("猛豹"),
            't' => Some("盲虎"),
            'g' => Some("金将"),
            'e' => Some("酔象"),
            'b' => Some("角行"),
            'r' => Some("飛車"),
            'h' => Some("龍馬"),
            'd' => Some("龍王"),
            'o' => Some("麒麟"),
            'x' => Some("鳳凰"),
            'k' => Some("玉将"),
            'n' => Some("獅子"),
            'q' => Some("奔王"),
            _ => None,
        }
    }
}

/// Parses the SFEN board field into 12 ranks of 12 cells: `Some((lowercase_code, promoted))`.
fn parse_sfen_board(sfen: &str) -> Vec<Vec<Option<(char, bool)>>> {
    let board = sfen.split(' ').next().unwrap_or("");
    board
        .split('/')
        .map(|row| {
            let mut cells = Vec::with_capacity(12);
            let bytes = row.as_bytes();
            let mut i = 0;
            while i < bytes.len() {
                if bytes[i].is_ascii_digit() {
                    let start = i;
                    while i < bytes.len() && bytes[i].is_ascii_digit() {
                        i += 1;
                    }
                    let n: usize = row[start..i].parse().unwrap_or(0);
                    cells.extend(std::iter::repeat_n(None, n));
                    continue;
                }
                let mut promoted = false;
                if bytes[i] == b'+' {
                    promoted = true;
                    i += 1;
                    if i >= bytes.len() {
                        break;
                    }
                }
                let ch = (bytes[i] as char).to_ascii_lowercase();
                i += 1;
                cells.push(Some((ch, promoted)));
            }
            cells
        })
        .collect()
}

/// Squares named in a USI move, e.g. `"7e7f7g"` -> `[(4, 5), (5, 5), (6, 5)]`.
fn parse_usi_squares(usi: &str) -> Vec<(usize, usize)> {
    let bytes = usi.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if !bytes[i].is_ascii_digit() {
            i += 1;
            continue;
        }
        let start = i;
        while i < bytes.len() && bytes[i].is_ascii_digit() && i - start < 2 {
            i += 1;
        }
        if i < bytes.len() && (b'a'..=b'l').contains(&bytes[i]) {
            if let Ok(file) = usi[start..i].parse::<usize>() {
                if (1..=12).contains(&file) {
                    let row = (bytes[i] - b'a') as usize;
                    let col = 12 - file;
                    out.push((row, col));
                }
            }
            i += 1;
        }
    }
    out
}

fn ja_sq_label(row: usize, col: usize) -> String {
    format!("{}{}", 12 - col, RANKS_JA[row])
}

/// Formats one move in traditional Japanese chu-shogi notation.
/// Returns `(notation, dest_square)` where `dest_square` feeds into the next move's `同` check.
fn format_ja_move(
    side: &str,
    usi: &str,
    sfen_before: &str,
    prev_dest: Option<(usize, usize)>,
) -> (String, Option<(usize, usize)>) {
    let sym = if side == "b" { "▲" } else { "△" };
    let sq = parse_usi_squares(usi);
    if sq.len() < 2 {
        return (format!("{sym}{usi}"), None);
    }
    let rows = parse_sfen_board(sfen_before);
    let from = sq[0];
    let Some(Some((code, promoted))) = rows.get(from.0).and_then(|r| r.get(from.1)).copied() else {
        return (format!("{sym}{usi}"), Some(*sq.last().unwrap()));
    };
    let piece = ja_piece_name(code, promoted).unwrap_or("？");
    let prom = if usi.ends_with('+') { "成" } else { "" };
    if sq.len() == 3 {
        let mid = sq[1];
        let to = sq[2];
        if to == from {
            let mid_piece = rows.get(mid.0).and_then(|r| r.get(mid.1)).copied().flatten();
            let note = if mid_piece.is_some() {
                format!("({}居食い)", ja_sq_label(mid.0, mid.1))
            } else {
                "(じっと)".to_owned()
            };
            return (format!("{sym}{}{piece}{note}", ja_sq_label(to.0, to.1)), Some(to));
        }
        return (
            format!("{sym}{}・{}{piece}{prom}", ja_sq_label(mid.0, mid.1), ja_sq_label(to.0, to.1)),
            Some(to),
        );
    }
    let to = sq[1];
    let dest = if prev_dest == Some(to) { "同".to_owned() } else { ja_sq_label(to.0, to.1) };
    (format!("{sym}{dest}{piece}{prom}"), Some(to))
}

/// Formats milliseconds with the countdown-clock method (`ceil` to whole seconds).
fn fmt_clock_ms(ms: i64) -> String {
    let s = if ms <= 0 { 0u64 } else { (ms as u64).div_ceil(1000) };
    let h = s / 3600;
    let m = (s % 3600) / 60;
    let ss = s % 60;
    if h > 0 {
        format!("{h}:{m:02}:{ss:02}")
    } else {
        format!("{m}:{ss:02}")
    }
}

struct RenderedMove {
    side: String,
    usi: String,
    elapsed_ms: u64,
    ja_text: String,
}

fn render_moves<'a>(
    initial_sfen: &'a str,
    iter: impl IntoIterator<Item = (&'a str, &'a str, u64, &'a str)>,
) -> Vec<RenderedMove> {
    let mut sfen_before = initial_sfen;
    let mut prev_dest = None;
    let mut out = Vec::new();
    for (side, usi, elapsed_ms, sfen_after) in iter {
        let (ja_text, dest) = format_ja_move(side, usi, sfen_before, prev_dest);
        prev_dest = dest;
        sfen_before = sfen_after;
        out.push(RenderedMove { side: side.to_owned(), usi: usi.to_owned(), elapsed_ms, ja_text });
    }
    out
}

/// The board, clocks, controls and move list; filled in by board.js (and viewer-b.js for Viewer B).
fn board_block(sente: &str, gote: &str, clocks: [&str; 2], moves: &[RenderedMove], viewer: Viewer, lang: Lang) -> Markup {
    let t = lang.strings();
    let is_ja = lang == Lang::Ja;
    let is_b = viewer == Viewer::B;
    html! {
        div.game-layout.viewer-b[is_b] {
            div.board-col {
                div.player-card.gote {
                    span.avatar { "☖" }
                    span.player-name { (player_link(gote)) }
                    span.clock #clock-w { (clocks[1]) }
                }
                div #board.board aria-label="board" {}
                div.player-card.sente {
                    span.avatar { "☗" }
                    span.player-name { (player_link(sente)) }
                    span.clock #clock-b { (clocks[0]) }
                }
                div.controls {
                    button type="button" data-step="first" title=(t.t_first) { "⏮" }
                    button type="button" data-step="back" title=(t.t_back) { "◀" }
                    span #ply.muted {}
                    button type="button" data-step="fwd" title=(t.t_fwd) { "▶" }
                    button type="button" data-step="last" title=(t.t_last) { "⏭" }
                    @if is_b {
                        span.ctrl-sep {}
                        button type="button" #btn-play title=(t.t_play) aria-pressed="false" {}
                        select #speed-select.ctrl-select title=(t.t_speed) aria-label=(t.t_speed) {
                            option value="1200" { "0.5×" }
                            option value="700" selected { "1×" }
                            option value="380" { "2×" }
                            option value="190" { "4×" }
                        }
                        span.ctrl-sep {}
                        button type="button" #btn-flip title=(t.t_flip) aria-pressed="false" {}
                        button type="button" #btn-sound title=(t.t_sound) aria-pressed="true" {}
                        button type="button" #btn-anim title=(t.t_anim) aria-pressed="true" { (t.anim_label) }
                        span #piece-style.piece-style role="group" aria-label=(t.t_pieces) {
                            button type="button" data-piece-style="kanji" title=(t.t_style_kanji) aria-pressed="true" { "漢" }
                            button type="button" data-piece-style="chess" title=(t.t_style_chess) aria-pressed="false" {}
                            button type="button" data-piece-style="letters" title=(t.t_style_letters) aria-pressed="false" { "A" }
                        }
                    } @else {
                        button type="button" #pieces title=(t.t_pieces) { "漢/A" }
                    }
                    span #sel-info.muted {}
                }
                p.hint-legend.muted.small { (t.hint_legend) }
                @if is_b {
                    details #piece-guide.piece-guide hidden {
                        summary { (t.piece_guide) }
                        div #piece-guide-body.piece-guide-body {}
                    }
                }
            }
            aside.panel-col {
                section.moves-panel {
                    h2 { (t.moves_h) }
                    ol #moves.moves {
                        @for m in moves {
                            li class=(if m.side == "b" { "sente" } else { "gote" }) data-usi=(m.usi) {
                                span.mv-text {
                                    @if is_ja {
                                        (m.ja_text)
                                    } @else {
                                        span.mark { (if m.side == "b" { "☗" } else { "☖" }) } (m.usi)
                                    }
                                }
                                span.mv-time { (i18n::format_elapsed(lang, m.elapsed_ms)) }
                            }
                        }
                    }
                }
            }
        }
    }
}

pub fn live_game(
    lang: Lang,
    viewer: Viewer,
    initial_ply: Option<usize>,
    st: &LiveState,
    cfg: Option<&LeagueConfig>,
) -> Markup {
    let t = lang.strings();
    let is_b = viewer == Viewer::B;
    let data = serde_json::json!({
        "live": true,
        "lang": lang.code(),
        "viewer": viewer.code(),
        "game_id": st.id,
        "initial_ply": initial_ply,
        "events": format!("/game/{}/events", st.id),
        "state": st,
    });
    let moves = render_moves(
        &st.initial_sfen,
        st.moves.iter().map(|m| (m.side, m.usi.as_str(), m.elapsed_ms, m.sfen.as_str())),
    );
    let live_clock = |side_idx: usize, side_code: &str| {
        let mut main = st.remaining_ms[side_idx] as i64;
        if st.started && st.to_move == side_code {
            main -= st.turn_used_ms as i64;
        }
        if main >= 0 || st.byoyomi_ms == 0 {
            format!("{} {}", t.clock_remaining, fmt_clock_ms(main))
        } else {
            format!("{} {}", t.clock_byoyomi, fmt_clock_ms(st.byoyomi_ms as i64 + main))
        }
    };
    let clock_b = live_clock(0, "b");
    let clock_w = live_clock(1, "w");
    let extra_head = if is_b {
        html! { link rel="stylesheet" href="/static/viewer-b.css"; }
    } else {
        html! {}
    };
    let page_path = game_url(&st.id, viewer, None);
    layout_with_head(&format!("{} {} {}", st.sente, t.vs, st.gote), lang, &page_path, extra_head, html! {
        div.game-head {
            h1 { (st.sente) " " (t.vs) " " (st.gote) }
            (viewer_switcher(&st.id, viewer, initial_ply, lang))
        }
        p.meta {
            a href=(format!("/league/{}", st.league)) { (st.league) } " · " (time_control(cfg, lang)) " · "
            span #status.live { @if st.started { "live" } @else { "starting" } }
        }
        (board_block(&st.sente, &st.gote, [&clock_b, &clock_w], &moves, viewer, lang))
        (json_script("game-data", &data))
        @if is_b {
            script src="/static/pieces-chess.js" defer {}
            script src="/static/viewer-b.js" defer {}
        }
        script src="/static/board.js" defer {}
    })
}

pub fn finished_game(
    lang: Lang,
    viewer: Viewer,
    initial_ply: Option<usize>,
    g: &GameRow,
    cfg: Option<&LeagueConfig>,
    initial_sfen: &str,
    moves: &[MoveRow],
) -> Markup {
    let t = lang.strings();
    let is_b = viewer == Viewer::B;
    let used = |side: &str| moves.iter().filter(|m| m.side == side).map(|m| m.elapsed_ms).sum::<i64>();
    let used_b = used("b");
    let used_w = used("w");
    let data = serde_json::json!({
        "live": false,
        "lang": lang.code(),
        "viewer": viewer.code(),
        "game_id": g.id,
        "initial_ply": initial_ply,
        "initial_sfen": initial_sfen,
        "moves": moves,
        "used_ms": [used_b, used_w],
    });
    let list = render_moves(
        initial_sfen,
        moves.iter().map(|m| (m.side, m.usi.as_str(), m.elapsed_ms.max(0) as u64, m.sfen.as_str())),
    );
    let clock_b = format!("{} {}", t.clock_used, fmt_clock_ms(used_b));
    let clock_w = format!("{} {}", t.clock_used, fmt_clock_ms(used_w));
    let dir = g.record_dir();
    let extra_head = if is_b {
        html! { link rel="stylesheet" href="/static/viewer-b.css"; }
    } else {
        html! {}
    };
    let page_path = game_url(&g.id, viewer, None);
    layout_with_head(&format!("{} {} {}", g.sente, t.vs, g.gote), lang, &page_path, extra_head, html! {
        div.game-head {
            h1 { (g.sente) " " (t.vs) " " (g.gote) }
            (viewer_switcher(&g.id, viewer, initial_ply, lang))
        }
        p.meta {
            a href=(format!("/league/{}", g.league)) { (g.league) } " · " (time_control(cfg, lang)) " · "
            span #status {
                @if let Some(e) = &g.ended_at {
                    @if lang == Lang::En {
                        (score(g.result.as_deref(), lang)) " " (g.reason.as_deref().map(|r| reason_text(r, lang)).unwrap_or_default())
                        " after " (g.ply_count) " plies · " (when(e))
                        @if !g.rated { " · " (t.unrated) }
                    } @else {
                        (score(g.result.as_deref(), lang)) " " (g.reason.as_deref().map(|r| reason_text(r, lang)).unwrap_or_default())
                        "（" (g.ply_count) "手）· " (when(e))
                        @if !g.rated { " · " (t.unrated) }
                    }
                } @else {
                    // Not live and never finished: the server stopped during it.
                    (i18n::unfinished_line(lang, moves.len()))
                }
            }
        }
        (board_block(&g.sente, &g.gote, [&clock_b, &clock_w], &list, viewer, lang))
        @if g.ended_at.is_some() {
            h2 { (t.record_h) }
            p.downloads {
                @for f in ["game.csa", "record.json", "moves.usi", "positions.sfen", "positions.tsv"] {
                    a href=(format!("/records/{dir}/{f}")) download=(format!("{}-{f}", g.id)) { (f) } " "
                }
            }
        }
        (json_script("game-data", &data))
        @if is_b {
            script src="/static/pieces-chess.js" defer {}
            script src="/static/viewer-b.js" defer {}
        }
        script src="/static/board.js" defer {}
    })
}

pub fn player(
    lang: Lang,
    name: &str,
    online: Option<&str>,
    ratings: &[(String, f64, i64)],
    h2h: &BTreeMap<(String, String), HeadToHead>,
    games: &[GameRow],
) -> Markup {
    let t = lang.strings();
    let shown = &games[..games.len().min(300)];
    layout(name, lang, &format!("/player/{name}"), html! {
        h1 { (name) }
        p.meta { @match online { Some(s) => { (t.online_prefix) (s) } None => { (t.offline) } } }
        @if !ratings.is_empty() {
            h2 { (t.ratings_h) }
            div.scroll { table {
                thead { tr { th { (t.th_league) } th.num { (t.th_rating) } th.num { (t.th_rated_games) } } }
                tbody { @for (league, r, n) in ratings {
                    tr {
                        td { a href=(format!("/league/{league}")) { (league) } }
                        td.num { (format!("{r:.0}")) @if (*n as u32) < PUBLISH_AFTER { "?" } }
                        td.num { (n) }
                    }
                } }
            } }
        }
        h2 { (t.h2h_h) }
        div.scroll { table {
            thead { tr { th.wide { (t.th_league) } th { (t.th_opponent) } th.num { (t.th_w) } th.num { (t.th_d) } th.num { (t.th_l) } th.num { (t.th_score) } } }
            tbody { @for ((league, _), h) in h2h {
                @let n = h.wins + h.draws + h.losses;
                tr {
                    td.wide { (league) } td { (player_link(&h.opponent)) }
                    td.num { (h.wins) } td.num { (h.draws) } td.num { (h.losses) }
                    td.num { @if n > 0 { (format!("{:.0}%", 100.0 * (h.wins as f64 + h.draws as f64 / 2.0) / n as f64)) } @else { "–" } }
                }
            } }
        } }
        h2 { (t.games_h) }
        p.muted.small { (i18n::games_count(lang, games.len(), shown.len())) }
        div.scroll { table.results {
            thead { tr { th { (t.th_started) } th.wide { (t.th_league) } th { (t.th_colour) } th { (t.th_opponent) } th { (t.th_result) } th.num.wide { (t.th_plies) } th.wide { (t.record_h) } } }
            tbody { @for g in shown {
                @let sente = g.sente == name;
                @let mine = match (g.result.as_deref(), sente) {
                    (Some("+"), true) | (Some("-"), false) => "win",
                    (Some("+"), false) | (Some("-"), true) => "loss",
                    (Some("="), _) => "draw",
                    (Some(_), _) => "void",
                    (None, _) => "playing",
                };
                tr {
                    td.time { (stamp(&g.started_at)) }
                    td.wide { (g.league) }
                    td { (if sente { "☗" } else { "☖" }) span.wide { (if sente { t.colour_sente } else { t.colour_gote }) } }
                    td { (player_link(if sente { &g.gote } else { &g.sente })) }
                    td { (game_link(&g.id, i18n::result_word(lang, mine))) " " span.muted.wide { (g.reason.as_deref().map(|r| reason_text(r, lang)).unwrap_or_default()) } }
                    td.num.wide { (g.ply_count) }
                    td.wide { @if g.ended_at.is_some() { (view_links(&g.id, lang)) } }
                }
            } }
        } }
    })
}

pub fn listing(lang: Lang, path: &str, base: &str, entries: &[(String, bool)]) -> Markup {
    let title = if base.is_empty() { "records".to_owned() } else { format!("records/{base}") };
    let prefix = if base.is_empty() { "/records/".to_owned() } else { format!("/records/{base}/") };
    layout(&title, lang, path, html! {
        h1 { (title) }
        ul.plain.listing {
            @if !base.is_empty() { li { a href=(format!("{prefix}..")) { "../" } } }
            @for (name, dir) in entries {
                li { a href=(format!("{prefix}{name}{}", if *dir { "/" } else { "" })) { (name) @if *dir { "/" } } }
            }
        }
    })
}

pub fn news_page(lang: Lang) -> Markup {
    let t = lang.strings();
    layout(t.news, lang, "/news", html! {
        h1 { (t.news) }
        @for item in news::all() {
            article.news-full id=(item.slug) {
                h2 { (item.title(lang)) }
                p.meta { (item.date) }
                p { (item.body(lang)) }
            }
        }
    })
}

pub fn leagues_page(lang: Lang, leagues: &[LeagueInfo]) -> Markup {
    let t = lang.strings();
    layout(t.leagues, lang, "/leagues", html! {
        h1 { (t.leagues) }
        div.scroll {
            table {
                thead { tr { th { (t.th_league) } th.wide { (t.th_time) } th { (t.th_schedule) } th { (t.th_next) } th.num.wide { (t.th_games) } } }
                tbody {
                    @for l in leagues {
                        tr {
                            td { a href=(format!("/league/{}", l.name)) { (l.name) } }
                            td.wide { (time_control(l.config.as_ref(), lang)) }
                            td { (pairing_text(l.config.as_ref(), lang)) }
                            td.time { @if let Some(x) = l.next_round() { (stamp(&x)) } @else { "–" } }
                            td.num.wide { (l.games) }
                        }
                    }
                }
            }
        }
    })
}

pub fn online_page(lang: Lang, snap: &LobbySnapshot) -> Markup {
    let t = lang.strings();
    layout(t.online, lang, "/online", html! {
        h1 { (t.online) }
        @if snap.players.is_empty() {
            p.muted { (t.nobody) }
        } @else {
            p.muted.small { (i18n::online_count(lang, snap.players.len())) }
            ul.plain {
                @for (name, state) in &snap.players {
                    li { (player_link(name)) " " span.muted { (state) } }
                }
            }
        }
    })
}

pub fn games_page(lang: Lang, rows: &[LiveRow], next: Option<&(String, String)>) -> Markup {
    let t = lang.strings();
    layout(t.live, lang, "/games", html! {
        h1 { (t.live) }
        @if rows.is_empty() {
            p.muted { (t.none_live) }
        } @else {
            (live_table(rows, true, lang))
        }
        (next_round_line(next, true, lang))
    })
}

pub fn results_page(lang: Lang, games: &[GameRow]) -> Markup {
    let t = lang.strings();
    layout(t.results_full, lang, "/results", html! {
        h1 { (t.results_full) }
        (results_table(games, true, lang))
    })
}

pub fn standings_page(lang: Lang, tables: &[(String, Vec<Standing>)]) -> Markup {
    let t = lang.strings();
    layout(t.standings, lang, "/standings", html! {
        h1 { (t.standings) }
        @if tables.is_empty() {
            p.muted { (t.no_rated) }
        }
        @for (name, table) in tables {
            h2 { a href=(format!("/league/{name}")) { (name) } }
            div.scroll { (standings_table(table, lang)) }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::{fmt_clock_ms, format_ja_move, ja_piece_name, when};
    use crate::web::i18n::{self, Lang};

    const STARTPOS: &str =
        "lfcsgekgscfl/a1b1txot1b1a/mvrhdqndhrvm/pppppppppppp/3i4i3/12/12/3I4I3/PPPPPPPPPPPP/MVRHDNQDHRVM/A1B1TOXT1B1A/LFCSGKEGSCFL b - 1";

    #[test]
    fn when_shows_jst() {
        assert_eq!(when("2026-11-07T18:00:00.002Z"), "2026-11-08 03:00");
        assert_eq!(when("2026-11-07T14:59:59.000Z"), "2026-11-07 23:59");
        assert_eq!(when("not-a-time"), "not-a-time");
    }

    #[test]
    fn elapsed_formatting_omits_trailing_zeros() {
        let cases = [
            (12345, "12.345秒", "12.345 sec"),
            (12100, "12.1秒", "12.1 sec"),
            (12000, "12秒", "12 sec"),
            (50, "0.05秒", "0.05 sec"),
            (5, "0.005秒", "0.005 sec"),
            (0, "0秒", "0 sec"),
        ];
        for (ms, ja, en) in cases {
            assert_eq!(i18n::format_elapsed(Lang::Ja, ms), ja);
            assert_eq!(i18n::format_elapsed(Lang::En, ms), en);
        }
    }

    #[test]
    fn clock_formatting_matches_countdown_ceil() {
        assert_eq!(fmt_clock_ms(-500), "0:00");
        assert_eq!(fmt_clock_ms(0), "0:00");
        assert_eq!(fmt_clock_ms(1), "0:01");
        assert_eq!(fmt_clock_ms(1000), "0:01");
        assert_eq!(fmt_clock_ms(1001), "0:02");
        assert_eq!(fmt_clock_ms(754_000), "12:34");
        assert_eq!(fmt_clock_ms(3_661_000), "1:01:01");
    }

    #[test]
    fn japanese_move_notation_covers_special_cases() {
        // Opening pawn move from startpos.
        let (m1, d1) = format_ja_move("b", "8i8h", STARTPOS, None);
        assert_eq!(m1, "▲8八歩兵");
        assert_eq!(d1, Some((7, 4)));

        // Recapture on the same square uses 同.
        let recapture_sfen = "12/12/12/12/12/12/12/4N3h3/12/12/12/12 w - 1";
        let (m2, d2) = format_ja_move("w", "4h8h", recapture_sfen, d1);
        assert_eq!(m2, "△同龍馬");
        assert_eq!(d2, Some((7, 4)));

        // Promotion appends 成 using the pre-promotion piece name.
        let promo_sfen = "12/12/12/12/3h8/12/12/12/12/12/12/12 w - 1";
        let (m3, _) = format_ja_move("w", "9e9j+", promo_sfen, None);
        assert_eq!(m3, "△9十龍馬成");

        // Already-promoted piece moving later uses its promoted 2-kanji name.
        let promoted_sfen = "12/12/12/12/12/12/12/12/12/3+h8/12/12 w - 1";
        let (m4, _) = format_ja_move("w", "9j9h", promoted_sfen, None);
        assert_eq!(m4, "△9八角鷹");

        // Two-step lion move shows intermediate and final squares.
        let lion_sfen = "12/12/12/12/5N6/5p6/12/12/12/12/12/12 b - 1";
        let (m5, d5) = format_ja_move("b", "7e7f7g", lion_sfen, None);
        assert_eq!(m5, "▲7六・7七獅子");
        assert_eq!(d5, Some((6, 5)));

        // Igui (capture on mid and return to origin).
        let (m6, d6) = format_ja_move("b", "7e7f7e", lion_sfen, None);
        assert_eq!(m6, "▲7五獅子(7六居食い)");
        assert_eq!(d6, Some((4, 5)));

        // Jitto (step to empty mid and return to origin).
        let jitto_sfen = "12/12/12/12/5N6/12/12/12/12/12/12/12 b - 1";
        let (m7, _) = format_ja_move("b", "7e7f7e", jitto_sfen, None);
        assert_eq!(m7, "▲7五獅子(じっと)");

        // All 21 unpromoted and 18 promoted piece names have 2 characters.
        for c in "pliamvcsftgebrhdoxknq".chars() {
            let name = ja_piece_name(c, false).unwrap();
            assert_eq!(name.chars().count(), 2, "unpromoted {c}: {name}");
        }
        for c in "pliamvcsftgebrhdox".chars() {
            let name = ja_piece_name(c, true).unwrap();
            assert_eq!(name.chars().count(), 2, "promoted {c}: {name}");
        }
    }
}
