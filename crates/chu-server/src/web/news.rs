//! Site news: a static list for now (newest first). The featured-games blog
//! will grow out of this: dated entries with titles in both languages, each
//! linkable by its slug.

use super::i18n::Lang;

pub struct Item {
    pub slug: &'static str,
    /// ISO date, shown as-is.
    pub date: &'static str,
    pub title_ja: &'static str,
    pub title_en: &'static str,
    pub body_ja: &'static str,
    pub body_en: &'static str,
}

impl Item {
    pub fn title(&self, lang: Lang) -> &'static str {
        match lang {
            Lang::Ja => self.title_ja,
            Lang::En => self.title_en,
        }
    }

    pub fn body(&self, lang: Lang) -> &'static str {
        match lang {
            Lang::Ja => self.body_ja,
            Lang::En => self.body_en,
        }
    }
}

pub fn all() -> &'static [Item] {
    &NEWS
}

static NEWS: &[Item] = &[Item {
    slug: "bot-docs",
    date: "2026-12-12",
    title_ja: "Bot開発者向けドキュメントを公開予定",
    title_en: "Bot developer documentation coming soon",
    body_ja: "SFEN形式とCSAプロトコルに対応したBotを作れば、どなたでも対局に参加できます。\
              SFEN形式とCSAプロトコルの解説や、Botをサーバーに接続する手順は、今後公開する予定です。",
    body_en: "Anyone can enter a bot that supports the SFEN position format and the CSA protocol. \
              We plan to publish a guide explaining both and showing how to connect your bot to the server.",
}];
