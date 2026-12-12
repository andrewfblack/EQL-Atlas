# EQL Map Tools themes

In **Settings → Appearance**, choose **Select Themes Folder** and select this `themes` directory (not an individual theme). Pick **Moonlit** to try the example or **Default** to return to the original look.

To make your own, copy the `moonlit/` folder, rename the copy, and edit its `theme.json`. Keep any images under that theme’s `assets/` directory:

```text
themes/
  my-theme/
    theme.json
    assets/
      banner.png
      map.webp
```

`version` must be `1`, and `name` is the label shown in Settings. Both `colors` and `assets` are optional; omitted values keep the default styling. Colors accept `#RGB` or `#RRGGBB`.

| Config section | Supported keys |
| --- | --- |
| `colors` | `background`, `text`, `surface` (headers and dialogs), `panel` (sidebar and cards), `control`, `hover`, `accent`, `border`, `muted`, `link`, `mapBackground` |
| `assets` | `headerImage`, `mapImage` |

Use local paths like `assets/banner.png`. Images can be PNG, JPEG, WebP, GIF, AVIF, or SVG (up to 8 MiB each). They are displayed behind the header or map, cropped to fill. Files are read locally, not uploaded. Theme configs cannot load scripts, CSS, or remote URLs.

After editing a theme, click **Reload themes**. If your browser uses the fallback folder picker, select the folder again instead. Chrome and Edge can remember the folder and the selected theme; if access expires, use **Reload themes** to grant access again.
