//! Japanese/English UI strings. Japanese is the default; the `lang` cookie
//! (`ja` or `en`, set by `/lang/{ja,en}`) remembers the visitor's choice.
//! The `#status` live badge stays in English because it doubles as machine
//! state for the gate scripts.

use axum::http::{header, HeaderMap};

#[derive(Copy, Clone, Debug, PartialEq, Eq, Default)]
pub enum Lang {
    #[default]
    Ja,
    En,
}

impl Lang {
    /// From the request cookies; Japanese for first-time visitors.
    pub fn from_headers(h: &HeaderMap) -> Lang {
        for v in h.get_all(header::COOKIE) {
            if let Ok(s) = v.to_str() {
                for part in s.split(';') {
                    match part.trim() {
                        "lang=en" => return Lang::En,
                        "lang=ja" => return Lang::Ja,
                        _ => {}
                    }
                }
            }
        }
        Lang::default()
    }

    pub fn code(self) -> &'static str {
        match self {
            Lang::Ja => "ja",
            Lang::En => "en",
        }
    }

    pub fn strings(self) -> Strings {
        match self {
            Lang::Ja => Strings::JA,
            Lang::En => Strings::EN,
        }
    }
}

/// Every fixed UI string, both languages side by side; parameterized ones are
/// the free functions below so English output stays byte-identical.
#[derive(Clone, Copy)]
pub struct Strings {
    pub site_tag: &'static str,
    pub nav_leagues: &'static str,
    pub nav_news: &'static str,
    pub nav_records: &'static str,
    pub footer_times: &'static str,
    pub back_link: &'static str,
    pub home_title: &'static str,
    pub news: &'static str,
    pub leagues: &'static str,
    pub online: &'static str,
    pub live: &'static str,
    pub results: &'static str,
    pub results_full: &'static str,
    pub standings: &'static str,
    pub view_all: &'static str,
    pub th_league: &'static str,
    pub th_time: &'static str,
    pub th_schedule: &'static str,
    pub th_next: &'static str,
    pub th_games: &'static str,
    pub th_started: &'static str,
    pub th_sente: &'static str,
    pub th_gote: &'static str,
    pub th_plies: &'static str,
    pub th_to_move: &'static str,
    pub watch: &'static str,
    pub watch_b: &'static str,
    pub watch_b_title: &'static str,
    pub none_live: &'static str,
    pub nobody: &'static str,
    pub next_round: &'static str,
    pub th_ended: &'static str,
    pub th_result: &'static str,
    pub view_a: &'static str,
    pub view_b: &'static str,
    pub viewer_a: &'static str,
    pub viewer_b: &'static str,
    pub th_rank: &'static str,
    pub th_player: &'static str,
    pub th_rating: &'static str,
    pub th_rated_games: &'static str,
    pub th_colour: &'static str,
    pub th_w: &'static str,
    pub th_d: &'static str,
    pub th_l: &'static str,
    pub th_last: &'static str,
    pub rounds: &'static str,
    pub th_round: &'static str,
    pub th_queued: &'static str,
    pub th_pairings: &'static str,
    pub th_sat_out: &'static str,
    pub test_on_demand: &'static str,
    pub on_demand: &'static str,
    pub unrated_suffix: &'static str,
    pub jcsa_suffix: &'static str,
    pub not_listed: &'static str,
    pub moves_h: &'static str,
    pub record_h: &'static str,
    pub vs: &'static str,
    pub unrated: &'static str,
    pub no_rated: &'static str,
    pub t_first: &'static str,
    pub t_back: &'static str,
    pub t_fwd: &'static str,
    pub t_last: &'static str,
    pub t_pieces: &'static str,
    pub t_style_kanji: &'static str,
    pub t_style_chess: &'static str,
    pub t_style_letters: &'static str,
    pub piece_guide: &'static str,
    pub t_play: &'static str,
    pub t_speed: &'static str,
    pub t_flip: &'static str,
    pub t_sound: &'static str,
    pub t_anim: &'static str,
    pub anim_label: &'static str,
    pub hint_legend: &'static str,
    pub ratings_h: &'static str,
    pub h2h_h: &'static str,
    pub th_opponent: &'static str,
    pub th_score: &'static str,
    pub games_h: &'static str,
    pub colour_sente: &'static str,
    pub colour_gote: &'static str,
    pub online_prefix: &'static str,
    pub offline: &'static str,
    pub clock_used: &'static str,
    pub clock_remaining: &'static str,
    pub clock_byoyomi: &'static str,
    pub elapsed_unit: &'static str,
}

impl Strings {
    const EN: Strings = Strings {
        site_tag: "chu shogi",
        nav_leagues: "Leagues",
        nav_news: "News",
        nav_records: "Records",
        footer_times: "Times are JST.",
        back_link: "Back to the leagues",
        home_title: "Chu shogi server",
        news: "News",
        leagues: "Leagues",
        online: "Online",
        live: "Games in progress",
        results: "Latest results",
        results_full: "Results",
        standings: "Standings",
        view_all: "View all →",
        th_league: "League",
        th_time: "Time control",
        th_schedule: "Schedule",
        th_next: "Next round",
        th_games: "Games",
        th_started: "Started",
        th_sente: "Sente",
        th_gote: "Gote",
        th_plies: "Plies",
        th_to_move: "To move",
        watch: "watch",
        watch_b: "B",
        watch_b_title: "Watch in Viewer B",
        none_live: "None right now.",
        nobody: "Nobody.",
        next_round: "Next round: ",
        th_ended: "Ended",
        th_result: "Result",
        view_a: "View A",
        view_b: "View B",
        viewer_a: "Viewer A",
        viewer_b: "Viewer B",
        th_rank: "#",
        th_player: "Player",
        th_rating: "Rating",
        th_rated_games: "Rated games",
        th_colour: "Colour",
        th_w: "W",
        th_d: "D",
        th_l: "L",
        th_last: "Last played",
        rounds: "Rounds",
        th_round: "Round",
        th_queued: "Queued",
        th_pairings: "Pairings (sente vs gote)",
        th_sat_out: "Sat out",
        test_on_demand: "test, on demand",
        on_demand: "on demand",
        unrated_suffix: ", unrated",
        jcsa_suffix: ", JCSA rules",
        not_listed: "not in the league list",
        moves_h: "Moves",
        record_h: "Record",
        vs: "vs",
        unrated: "unrated",
        no_rated: "No rated games yet.",
        t_first: "first position",
        t_back: "back",
        t_fwd: "forward",
        t_last: "latest position",
        t_pieces: "letters or kanji",
        t_style_kanji: "Japanese kanji pieces",
        t_style_chess: "Chess-style icon pieces",
        t_style_letters: "Letter pieces",
        piece_guide: "Piece guide (21 base + promoted icons)",
        t_play: "auto replay",
        t_speed: "replay speed",
        t_flip: "flip board",
        t_sound: "toggle sound",
        t_anim: "toggle animations",
        anim_label: "Anim",
        hint_legend: "Click a piece to see where it can move.",
        ratings_h: "Ratings",
        h2h_h: "Head to head",
        th_opponent: "Opponent",
        th_score: "Score",
        games_h: "Games",
        colour_sente: " sente",
        colour_gote: " gote",
        online_prefix: "online, ",
        offline: "offline",
        clock_used: "Used",
        clock_remaining: "Remaining",
        clock_byoyomi: "Byoyomi",
        elapsed_unit: " sec",
    };

    const JA: Strings = Strings {
        site_tag: "中将棋",
        nav_leagues: "リーグ",
        nav_news: "お知らせ",
        nav_records: "記録",
        footer_times: "時刻は日本時間",
        back_link: "リーグ一覧に戻る",
        home_title: "中将棋サーバー",
        news: "お知らせ",
        leagues: "リーグ",
        online: "オンライン",
        live: "進行中の対局",
        results: "最新の結果",
        results_full: "結果一覧",
        standings: "順位表",
        view_all: "すべて見る →",
        th_league: "リーグ",
        th_time: "持ち時間",
        th_schedule: "開催",
        th_next: "次ラウンド",
        th_games: "対局数",
        th_started: "開始",
        th_sente: "先手",
        th_gote: "後手",
        th_plies: "手数",
        th_to_move: "手番",
        watch: "観戦",
        watch_b: "B",
        watch_b_title: "ビューアBで観戦",
        none_live: "現在ありません。",
        nobody: "誰もいません。",
        next_round: "次ラウンド: ",
        th_ended: "終了",
        th_result: "結果",
        view_a: "見るA",
        view_b: "見るB",
        viewer_a: "ビューアA",
        viewer_b: "ビューアB",
        th_rank: "#",
        th_player: "プレイヤー",
        th_rating: "レート",
        th_rated_games: "レート対象局",
        th_colour: "先後",
        th_w: "勝",
        th_d: "分",
        th_l: "敗",
        th_last: "最終対局",
        rounds: "ラウンド",
        th_round: "ラウンド",
        th_queued: "待機",
        th_pairings: "組み合わせ（先手 vs 後手）",
        th_sat_out: "休場",
        test_on_demand: "テスト（随時）",
        on_demand: "随時",
        unrated_suffix: "、レート対象外",
        jcsa_suffix: "、JCSAルール",
        not_listed: "リーグ一覧にありません",
        moves_h: "棋譜",
        record_h: "記録",
        vs: "対",
        unrated: "レート対象外",
        no_rated: "まだレート対象の対局がありません。",
        t_first: "最初の局面",
        t_back: "1手戻る",
        t_fwd: "1手進む",
        t_last: "最新の局面",
        t_pieces: "英字・漢字切替",
        t_style_kanji: "漢字駒",
        t_style_chess: "チェス風アイコン駒",
        t_style_letters: "英字駒",
        piece_guide: "チェス風アイコン駒一覧（基本21種＋成駒）",
        t_play: "自動再生",
        t_speed: "再生速度",
        t_flip: "盤面反転",
        t_sound: "効果音 ON/OFF",
        t_anim: "アニメーション ON/OFF",
        anim_label: "動",
        hint_legend: "駒をクリックすると移動できるマスが表示されます。",
        ratings_h: "レート",
        h2h_h: "直接対決",
        th_opponent: "相手",
        th_score: "勝率",
        games_h: "対局",
        colour_sente: " 先手",
        colour_gote: " 後手",
        online_prefix: "オンライン、",
        offline: "オフライン",
        clock_used: "消費時間",
        clock_remaining: "残り時間",
        clock_byoyomi: "秒読み",
        elapsed_unit: "秒",
    };
}

/// `every 30 min` / `30分ごと`.
pub fn every_min(lang: Lang, n: u64) -> String {
    match lang {
        Lang::En => format!("every {n} min"),
        Lang::Ja => format!("{n}分ごと"),
    }
}

/// `a round every 30 min, cutoff 15 s`.
pub fn every_round(lang: Lang, every_min: u64, cutoff_s: u64) -> String {
    match lang {
        Lang::En => format!("a round every {every_min} min, cutoff {cutoff_s} s"),
        Lang::Ja => format!("{every_min}分ごとに1ラウンド、締切{cutoff_s}秒"),
    }
}

/// `600 s + 10 s Fischer` in the visitor's language.
pub fn time_control_text(lang: Lang, total_s: u64, byoyomi_s: u64, increment_s: u64) -> String {
    match lang {
        Lang::En => match (byoyomi_s, increment_s) {
            (0, 0) => format!("{total_s} s"),
            (0, inc) => format!("{total_s} s + {inc} s Fischer"),
            (byo, _) => format!("{total_s} s + {byo} s byoyomi"),
        },
        Lang::Ja => match (byoyomi_s, increment_s) {
            (0, 0) => format!("{total_s}秒"),
            (0, inc) => format!("{total_s}秒 + {inc}秒 フィッシャー"),
            (byo, _) => format!("{total_s}秒 + {byo}秒 秒読み"),
        },
    }
}

/// `15 rounds so far; the latest:`.
pub fn rounds_sub(lang: Lang, n: i64) -> String {
    match lang {
        Lang::En => format!("{n} rounds so far; the latest:"),
        Lang::Ja => format!("これまで{n}ラウンド。最新:"),
    }
}

/// The `?` behind a provisional rating.
pub fn prov_title(lang: Lang, need: u32) -> String {
    match lang {
        Lang::En => format!("provisional: under {need} rated games"),
        Lang::Ja => format!("暫定：レート対象局が{need}局未満"),
    }
}

/// How the standings are computed.
pub fn standings_note(lang: Lang, need: u32) -> String {
    match lang {
        Lang::En => format!(
            "Bradley–Terry fit over all rated games, 200 points = 76% expected score, mean 1500; \
             published from {need} games (“?” = provisional)."
        ),
        Lang::Ja => format!(
            "全レート対象局からのBradley–Terry推定。200点差は76%の期待勝率、平均1500。\
             {need}局以上で公開（「?」は暫定）。"
        ),
    }
}

/// `8 of 23 online.` under a capped preview.
pub fn online_capped(lang: Lang, shown: usize, total: usize) -> String {
    match lang {
        Lang::En => format!("{shown} of {total} online."),
        Lang::Ja => format!("オンライン{total}人（{shown}人を表示）。"),
    }
}

/// `23 online.` on the full page.
pub fn online_count(lang: Lang, total: usize) -> String {
    match lang {
        Lang::En => format!("{total} online."),
        Lang::Ja => format!("オンライン{total}人。"),
    }
}

/// `300 games` / `300 games, the latest 300 shown.`
pub fn games_count(lang: Lang, total: usize, shown: usize) -> String {
    match lang {
        Lang::En if total > shown => format!("{total} games, the latest {shown} shown."),
        Lang::En => format!("{total} games."),
        Lang::Ja if total > shown => format!("全{total}局（最新の{shown}局を表示）。"),
        Lang::Ja => format!("全{total}局。"),
    }
}

/// `unfinished after 12 plies (the server stopped during the game)`.
pub fn unfinished_line(lang: Lang, plies: usize) -> String {
    match lang {
        Lang::En => format!("unfinished after {plies} plies (the server stopped during the game)"),
        Lang::Ja => format!("{plies}手で中断（対局中にサーバーが停止）"),
    }
}

/// The player page's per-game result: `win`, `loss`, `draw`, `void`, `playing`.
pub fn result_word<'a>(lang: Lang, word: &'a str) -> &'a str {
    match lang {
        Lang::En => word,
        Lang::Ja => match word {
            "win" => "勝ち",
            "loss" => "負け",
            "draw" => "引き分け",
            "void" => "無効",
            "playing" => "対局中",
            _ => "–",
        },
    }
}

/// Formats a move's elapsed time in seconds with up to three decimal places,
/// omitting trailing fractional zeros and the decimal point for whole seconds.
pub fn format_elapsed(lang: Lang, ms: u64) -> String {
    let whole = ms / 1000;
    let frac = ms % 1000;
    let unit = lang.strings().elapsed_unit;
    if frac == 0 {
        format!("{whole}{unit}")
    } else if frac.is_multiple_of(100) {
        format!("{whole}.{}{unit}", frac / 100)
    } else if frac.is_multiple_of(10) {
        format!("{whole}.{:02}{unit}", frac / 10)
    } else {
        format!("{whole}.{frac:03}{unit}")
    }
}

/// Percent-encodes a same-site path for the `next` query of `/lang/*`.
pub fn encode_next(path: &str) -> String {
    let mut out = String::with_capacity(path.len());
    for b in path.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~' | b'/') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}
