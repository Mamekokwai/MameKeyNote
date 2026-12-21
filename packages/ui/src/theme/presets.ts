export type ThemeVariant = "light" | "dark";
export type ThemeVariantPreference = "auto" | ThemeVariant;

export type ColorScheme =
  | "default"
  | "github"
  | "linear"
  | "notion"
  | "vercel"
  | "catppuccin"
  | "everforest"
  | "gruvbox"
  | "one"
  | "rose-pine"
  | "solarized"
  | "argus";

export interface ThemePreset {
  readonly surface: string;
  readonly ink: string;
  readonly accent: string;
  readonly contrast: number;
  readonly borderSubtle: string;
  readonly borderStrong: string;
  readonly semanticColors: {
    readonly ready: string;
    readonly busy: string;
    readonly warning: string;
    readonly danger: string;
  };
}

export const SCHEME_LABELS: Record<ColorScheme, string> = {
  default: "默认中性",
  github: "GitHub",
  linear: "Linear",
  notion: "Notion",
  vercel: "Vercel",
  catppuccin: "Catppuccin",
  everforest: "Everforest",
  gruvbox: "Gruvbox",
  one: "One",
  "rose-pine": "Rosé Pine",
  solarized: "Solarized",
  argus: "Argus Fluent",
};

export const THEME_PRESETS: Record<
  ThemeVariant,
  Record<ColorScheme, ThemePreset>
> = {
  light: {
    default: {
      surface: "#ffffff",
      ink: "#1c2330",
      accent: "#2f5fa7",
      contrast: 45,
      borderSubtle: "#e3e5ea",
      borderStrong: "#c9ced6",
      semanticColors: {
        ready: "#2e6b3f",
        busy: "#2f5fa7",
        warning: "#8a4b08",
        danger: "#9b1c1c",
      },
    },
    github: {
      surface: "#ffffff",
      ink: "#1f2328",
      accent: "#0969da",
      contrast: 45,
      borderSubtle: "#d8dee4",
      borderStrong: "#afb8c1",
      semanticColors: {
        ready: "#1a7f37",
        busy: "#0969da",
        warning: "#9a6700",
        danger: "#cf222e",
      },
    },
    linear: {
      surface: "#fcfcfd",
      ink: "#1b1b1b",
      accent: "#5e6ad2",
      contrast: 45,
      borderSubtle: "#d8d9df",
      borderStrong: "#b9bbc6",
      semanticColors: {
        ready: "#2f7d49",
        busy: "#5e6ad2",
        warning: "#9a6700",
        danger: "#c94446",
      },
    },
    notion: {
      surface: "#ffffff",
      ink: "#37352f",
      accent: "#3183d8",
      contrast: 45,
      borderSubtle: "#dfdfde",
      borderStrong: "#c4c3bf",
      semanticColors: {
        ready: "#2b7a4b",
        busy: "#3183d8",
        warning: "#9a6700",
        danger: "#a31515",
      },
    },
    vercel: {
      surface: "#ffffff",
      ink: "#171717",
      accent: "#006aff",
      contrast: 40,
      borderSubtle: "#e0e0e0",
      borderStrong: "#bdbdbd",
      semanticColors: {
        ready: "#288948",
        busy: "#006aff",
        warning: "#9a6700",
        danger: "#d92638",
      },
    },
    catppuccin: {
      surface: "#eff1f5",
      ink: "#4c4f69",
      accent: "#8839ef",
      contrast: 45,
      borderSubtle: "#d5d8e2",
      borderStrong: "#b8bdd0",
      semanticColors: {
        ready: "#40a02b",
        busy: "#8839ef",
        warning: "#df8e1d",
        danger: "#d20f39",
      },
    },
    everforest: {
      surface: "#fdf6e3",
      ink: "#5c6a72",
      accent: "#93b259",
      contrast: 45,
      borderSubtle: "#e3ddc9",
      borderStrong: "#c8c2af",
      semanticColors: {
        ready: "#6f8701",
        busy: "#3a94c5",
        warning: "#b57614",
        danger: "#c14a4a",
      },
    },
    gruvbox: {
      surface: "#fbf1c7",
      ink: "#3c3836",
      accent: "#458588",
      contrast: 45,
      borderSubtle: "#dcd2ae",
      borderStrong: "#bfb490",
      semanticColors: {
        ready: "#79740e",
        busy: "#458588",
        warning: "#b57614",
        danger: "#cc241d",
      },
    },
    one: {
      surface: "#fafafa",
      ink: "#383a42",
      accent: "#526fff",
      contrast: 45,
      borderSubtle: "#dcdde0",
      borderStrong: "#bebfc5",
      semanticColors: {
        ready: "#3b8c47",
        busy: "#526fff",
        warning: "#986801",
        danger: "#c9493f",
      },
    },
    "rose-pine": {
      surface: "#faf4ed",
      ink: "#575279",
      accent: "#d7827e",
      contrast: 45,
      borderSubtle: "#e0d9d7",
      borderStrong: "#c6bec4",
      semanticColors: {
        ready: "#56949f",
        busy: "#907aa9",
        warning: "#ea9d34",
        danger: "#b4637a",
      },
    },
    solarized: {
      surface: "#fdf6e3",
      ink: "#657b83",
      accent: "#b58900",
      contrast: 45,
      borderSubtle: "#e5dfc9",
      borderStrong: "#ccc5b0",
      semanticColors: {
        ready: "#859900",
        busy: "#268bd2",
        warning: "#b58900",
        danger: "#dc322f",
      },
    },
    argus: {
      surface: "#f3f3f3",
      ink: "#1b1c22",
      accent: "#0067c0",
      contrast: 46,
      borderSubtle: "#e2e4e9",
      borderStrong: "#c4c8d0",
      semanticColors: {
        ready: "#1f9d55",
        busy: "#0067c0",
        warning: "#c27a00",
        danger: "#c42b1c",
      },
    },
  },
  dark: {
    default: {
      surface: "#262626",
      ink: "#d1d5dc",
      accent: "#8ba1c0",
      contrast: 60,
      borderSubtle: "#404040",
      borderStrong: "#5f5f5f",
      semanticColors: {
        ready: "#82ad8b",
        busy: "#8ba1c0",
        warning: "#c19b5c",
        danger: "#c98383",
      },
    },
    github: {
      surface: "#0d1117",
      ink: "#e6edf3",
      accent: "#1f6feb",
      contrast: 60,
      borderSubtle: "#30363d",
      borderStrong: "#484f58",
      semanticColors: {
        ready: "#3fb950",
        busy: "#58a6ff",
        warning: "#d29922",
        danger: "#f85149",
      },
    },
    linear: {
      surface: "#0f0f11",
      ink: "#e3e4e6",
      accent: "#606acc",
      contrast: 60,
      borderSubtle: "#2c2d33",
      borderStrong: "#464852",
      semanticColors: {
        ready: "#69c967",
        busy: "#606acc",
        warning: "#d29922",
        danger: "#ff7e78",
      },
    },
    notion: {
      surface: "#191919",
      ink: "#d9d9d8",
      accent: "#3183d8",
      contrast: 60,
      borderSubtle: "#363636",
      borderStrong: "#525252",
      semanticColors: {
        ready: "#4ec9b0",
        busy: "#529cca",
        warning: "#cb912f",
        danger: "#e16259",
      },
    },
    vercel: {
      surface: "#0a0a0a",
      ink: "#ededed",
      accent: "#0070f3",
      contrast: 50,
      borderSubtle: "#2a2a2a",
      borderStrong: "#454545",
      semanticColors: {
        ready: "#34c759",
        busy: "#3291ff",
        warning: "#f5a623",
        danger: "#f13342",
      },
    },
    catppuccin: {
      surface: "#1e1e2e",
      ink: "#cdd6f4",
      accent: "#cba6f7",
      contrast: 60,
      borderSubtle: "#3b3d54",
      borderStrong: "#585b70",
      semanticColors: {
        ready: "#a6e3a1",
        busy: "#89b4fa",
        warning: "#f9e2af",
        danger: "#f38ba8",
      },
    },
    everforest: {
      surface: "#2d353b",
      ink: "#d3c6aa",
      accent: "#a7c080",
      contrast: 60,
      borderSubtle: "#475258",
      borderStrong: "#5f6c72",
      semanticColors: {
        ready: "#a7c080",
        busy: "#7fbbb3",
        warning: "#dbbc7f",
        danger: "#e67e80",
      },
    },
    gruvbox: {
      surface: "#282828",
      ink: "#ebdbb2",
      accent: "#458588",
      contrast: 60,
      borderSubtle: "#44413c",
      borderStrong: "#625d55",
      semanticColors: {
        ready: "#b8bb26",
        busy: "#83a598",
        warning: "#fabd2f",
        danger: "#fb4934",
      },
    },
    one: {
      surface: "#282c34",
      ink: "#abb2bf",
      accent: "#4d78cc",
      contrast: 60,
      borderSubtle: "#3e4451",
      borderStrong: "#565e70",
      semanticColors: {
        ready: "#8cc265",
        busy: "#61afef",
        warning: "#e5c07b",
        danger: "#e06c75",
      },
    },
    "rose-pine": {
      surface: "#232136",
      ink: "#e0def4",
      accent: "#ea9a97",
      contrast: 60,
      borderSubtle: "#3e3b56",
      borderStrong: "#585476",
      semanticColors: {
        ready: "#9ccfd8",
        busy: "#c4a7e7",
        warning: "#f6c177",
        danger: "#eb6f92",
      },
    },
    solarized: {
      surface: "#002b36",
      ink: "#839496",
      accent: "#268bd2",
      contrast: 60,
      borderSubtle: "#1a434d",
      borderStrong: "#335d67",
      semanticColors: {
        ready: "#859900",
        busy: "#268bd2",
        warning: "#b58900",
        danger: "#dc322f",
      },
    },
    argus: {
      surface: "#202020",
      ink: "#f1f2f6",
      accent: "#4cc2ff",
      contrast: 62,
      borderSubtle: "#2e3038",
      borderStrong: "#434652",
      semanticColors: {
        ready: "#4fd18b",
        busy: "#4cc2ff",
        warning: "#f4b446",
        danger: "#ff6a5c",
      },
    },
  },
};

export const COLOR_SCHEMES: readonly ColorScheme[] = [
  "default",
  "github",
  "linear",
  "notion",
  "vercel",
  "catppuccin",
  "everforest",
  "gruvbox",
  "one",
  "rose-pine",
  "solarized",
  "argus",
];

export function getThemePreset(
  variant: ThemeVariant,
  scheme: ColorScheme,
): ThemePreset {
  return THEME_PRESETS[variant][scheme] ?? THEME_PRESETS[variant].default;
}
