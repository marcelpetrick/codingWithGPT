// Color themes: a theme maps semantic names to colors.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use ratatui::style::Color;

/// Names of the built-in themes, in cycle order.
pub const BUILTIN: [&str; 7] = [
    "default",
    "btop",
    "dracula",
    "tokyo-night",
    "nord",
    "ocean",
    "mono",
];

/// A palette: semantic names used by every widget.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Theme {
    pub name: String,
    /// Bars, graphs and titles at normal load.
    pub accent: Color,
    /// Secondary bars and dim text.
    pub accent_dim: Color,
    /// Usage from 70 % up to 90 %.
    pub warn: Color,
    /// Usage from 90 % up.
    pub crit: Color,
    /// Normal text.
    pub text: Color,
    /// Background of the selected process row.
    pub selected: Color,
    /// Box borders.
    pub border: Color,
}

impl Theme {
    /// The built-in theme with this name; unknown names give "default".
    pub fn builtin(name: &str) -> Theme {
        match name {
            "mono" => Theme {
                name: "mono".into(),
                accent: rgb(200, 200, 200),
                accent_dim: rgb(120, 120, 120),
                warn: rgb(255, 255, 255),
                crit: rgb(255, 255, 255),
                text: rgb(220, 220, 220),
                selected: rgb(60, 60, 60),
                border: rgb(90, 90, 90),
            },
            "ocean" => Theme {
                name: "ocean".into(),
                accent: rgb(64, 160, 255),
                accent_dim: rgb(40, 90, 160),
                warn: rgb(255, 190, 60),
                crit: rgb(255, 80, 80),
                text: rgb(200, 220, 240),
                selected: rgb(20, 60, 100),
                border: rgb(50, 80, 120),
            },
            // The four palettes below copy the colors of the btop theme files
            // installed on this system (/usr/share/btop/themes), mapped to our
            // semantic slots: text = main_fg, accent = cpu_start, warn = cpu_mid,
            // crit = cpu_end, selected = selected_bg, border = the box color.
            "btop" => Theme {
                name: "btop".into(),
                accent: rgb(80, 250, 123),
                accent_dim: rgb(98, 114, 164),
                warn: rgb(241, 250, 140),
                crit: rgb(255, 85, 85),
                text: rgb(248, 248, 242),
                selected: rgb(68, 71, 90),
                border: rgb(98, 114, 164),
            },
            "dracula" => Theme {
                name: "dracula".into(),
                accent: rgb(189, 147, 249),
                accent_dim: rgb(98, 114, 164),
                warn: rgb(139, 233, 253),
                crit: rgb(255, 85, 85),
                text: rgb(248, 248, 242),
                selected: rgb(68, 71, 90),
                border: rgb(98, 114, 164),
            },
            "tokyo-night" => Theme {
                name: "tokyo-night".into(),
                accent: rgb(158, 206, 106),
                accent_dim: rgb(86, 95, 137),
                warn: rgb(224, 175, 104),
                crit: rgb(247, 118, 142),
                text: rgb(207, 201, 194),
                selected: rgb(65, 72, 104),
                border: rgb(86, 95, 137),
            },
            "nord" => Theme {
                name: "nord".into(),
                accent: rgb(163, 190, 140),
                accent_dim: rgb(76, 86, 106),
                warn: rgb(235, 203, 139),
                crit: rgb(191, 97, 106),
                text: rgb(216, 222, 233),
                selected: rgb(76, 86, 106),
                border: rgb(76, 86, 106),
            },
            _ => Theme {
                name: "default".into(),
                accent: rgb(80, 200, 255),
                accent_dim: rgb(40, 110, 150),
                warn: rgb(255, 200, 60),
                crit: rgb(255, 80, 80),
                text: rgb(210, 210, 210),
                selected: rgb(30, 70, 100),
                border: rgb(70, 90, 110),
            },
        }
    }

    /// The color for a usage percentage: accent, then warn, then crit.
    pub fn usage(&self, pct: f64) -> Color {
        if pct >= 90.0 {
            self.crit
        } else if pct >= 70.0 {
            self.warn
        } else {
            self.accent
        }
    }

    /// Apply the user color overrides from the config, by semantic name.
    pub fn apply_overrides(&mut self, overrides: &std::collections::BTreeMap<String, String>) {
        for (name, spec) in overrides {
            let Some(color) = parse_color(spec) else {
                continue;
            };
            match name.as_str() {
                "accent" => self.accent = color,
                "accent_dim" => self.accent_dim = color,
                "warn" => self.warn = color,
                "crit" => self.crit = color,
                "text" => self.text = color,
                "selected" => self.selected = color,
                "border" => self.border = color,
                _ => {}
            }
        }
    }
}

/// An RGB color from three 0..=255 channels.
pub fn rgb(r: u8, g: u8, b: u8) -> Color {
    Color::Rgb(r, g, b)
}

/// Parse "#rrggbb" or a simple name: black red green yellow blue magenta cyan
/// white gray. Returns None for anything else.
pub fn parse_color(spec: &str) -> Option<Color> {
    let spec = spec.trim();
    if let Some(hex) = spec.strip_prefix('#') {
        if hex.len() != 6 {
            return None;
        }
        let r = u8::from_str_radix(&hex[0..2], 16).ok()?;
        let g = u8::from_str_radix(&hex[2..4], 16).ok()?;
        let b = u8::from_str_radix(&hex[4..6], 16).ok()?;
        return Some(rgb(r, g, b));
    }
    match spec.to_ascii_lowercase().as_str() {
        "black" => Some(rgb(0, 0, 0)),
        "red" => Some(rgb(200, 60, 60)),
        "green" => Some(rgb(60, 200, 90)),
        "yellow" => Some(rgb(220, 200, 60)),
        "blue" => Some(rgb(80, 140, 255)),
        "magenta" => Some(rgb(200, 80, 200)),
        "cyan" => Some(rgb(80, 200, 200)),
        "white" => Some(rgb(230, 230, 230)),
        "gray" | "grey" => Some(rgb(140, 140, 140)),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builtin_themes_exist() {
        for name in BUILTIN {
            assert_eq!(Theme::builtin(name).name, name);
        }
        assert_eq!(Theme::builtin("nope").name, "default");
    }

    #[test]
    fn usage_picks_thresholds() {
        let theme = Theme::builtin("default");
        assert_eq!(theme.usage(10.0), theme.accent);
        assert_eq!(theme.usage(69.9), theme.accent);
        assert_eq!(theme.usage(70.0), theme.warn);
        assert_eq!(theme.usage(89.9), theme.warn);
        assert_eq!(theme.usage(90.0), theme.crit);
        assert_eq!(theme.usage(100.0), theme.crit);
    }

    #[test]
    fn parse_color_hex_and_names() {
        assert_eq!(parse_color("#ff8000"), Some(rgb(255, 128, 0)));
        assert_eq!(parse_color("  #FF8000 "), Some(rgb(255, 128, 0)));
        assert_eq!(parse_color("blue"), Some(rgb(80, 140, 255)));
        assert_eq!(parse_color("GREY"), Some(rgb(140, 140, 140)));
        assert_eq!(parse_color("#12345"), None);
        assert_eq!(parse_color("#gg8000"), None);
        assert_eq!(parse_color("rainbow"), None);
    }

    #[test]
    fn parse_color_knows_every_name() {
        for name in [
            "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white", "gray", "grey",
        ] {
            assert!(parse_color(name).is_some(), "{name}");
        }
    }

    #[test]
    fn overrides_reach_every_slot() {
        let mut theme = Theme::builtin("default");
        let mut overrides = std::collections::BTreeMap::new();
        for slot in [
            "accent",
            "accent_dim",
            "warn",
            "crit",
            "text",
            "selected",
            "border",
        ] {
            overrides.insert(slot.to_string(), "#010203".to_string());
        }
        theme.apply_overrides(&overrides);
        for color in [
            theme.accent,
            theme.accent_dim,
            theme.warn,
            theme.crit,
            theme.text,
            theme.selected,
            theme.border,
        ] {
            assert_eq!(color, rgb(1, 2, 3));
        }
    }

    #[test]
    fn overrides_change_only_named_slots() {
        let mut theme = Theme::builtin("default");
        let base = theme.clone();
        let mut overrides = std::collections::BTreeMap::new();
        overrides.insert("accent".into(), "#010203".into());
        overrides.insert("bogus".into(), "#040506".into());
        overrides.insert("text".into(), "not-a-color".into());
        theme.apply_overrides(&overrides);
        assert_eq!(theme.accent, rgb(1, 2, 3));
        assert_eq!(theme.text, base.text);
        assert_eq!(theme.border, base.border);
    }
}
