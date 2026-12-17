# :cityscape: Gamla Slussen 3D

[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=bellmano_OldSlussen3D&metric=coverage)](https://sonarcloud.io/summary/overall?id=bellmano_OldSlussen3D)
[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=bellmano_OldSlussen3D&metric=security_rating)](https://sonarcloud.io/summary/overall?id=bellmano_OldSlussen3D)
[![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=bellmano_OldSlussen3D&metric=sqale_rating)](https://sonarcloud.io/summary/overall?id=bellmano_OldSlussen3D)
[![Reliability Rating](https://sonarcloud.io/api/project_badges/measure?project=bellmano_OldSlussen3D&metric=reliability_rating)](https://sonarcloud.io/summary/overall?id=bellmano_OldSlussen3D)
[![Bugs](https://sonarcloud.io/api/project_badges/measure?project=bellmano_OldSlussen3D&metric=bugs)](https://sonarcloud.io/summary/overall?id=bellmano_OldSlussen3D)
[![Vulnerabilities](https://sonarcloud.io/api/project_badges/measure?project=bellmano_OldSlussen3D&metric=vulnerabilities)](https://sonarcloud.io/summary/overall?id=bellmano_OldSlussen3D)
[![Code Smells](https://sonarcloud.io/api/project_badges/measure?project=bellmano_OldSlussen3D&metric=code_smells)](https://sonarcloud.io/summary/overall?id=bellmano_OldSlussen3D)

Explore Stockholm’s old Slussen through 66 linked panoramas from the City of Stockholm.

## :scroll: Introduction

Start with the view across the water towards Gamla stan, follow the arrows into Gula gången or visit the old Saltsjöbanan platform. The photographs show Slussen before and during redevelopment, including passages that have since disappeared.

The viewer renders the panoramas in your browser using JavaScript and WebGL. The interface and place names are in Swedish. The years shown (2014–2016) come from file modification dates and may differ from the dates the photographs were taken.

The original panoramas and laser scans come from the City of Stockholm's [Slussen i 3D collection at Digitala Stadsmuseet](https://digitalastadsmuseet.stockholm.se/fotoweb/archives/5031-F%C3%B6r-utvecklare-Slussen-i-3D/).

- `Scan_positioner_panorama.zip` contains the source images for the panoramic views.
- `Slussen_las.zip` contains laser scans in LAS format.
- `Slussen_subsampled_100M_pts.zip` contains a subsampled point cloud.

## :sparkles: Features

- Explore 66 panoramas across nine routes and browse 16 archival photographs.
- Drag to look around, scroll or pinch to zoom, and follow the arrows to move between viewpoints.
- Switch between street level, pedestrian passages and the waterfront on a three-level map.

## :test_tube: Local Development and Testing

The repository includes all web-ready images in [img/](img/). You can run and build the site without downloading the original ZIP archives.

1. Install the dependencies.

   ```powershell
   npm install
   ```

2. Start the Vite development server.

   ```powershell
   npm run dev
   ```

3. Vite opens the site in your browser and prints the local URL in the terminal. You can also press **F5** in VS Code.

Run the Vitest suite with `npm test` or generate an Istanbul coverage report with the following command.

```powershell
npm run test:coverage
```

Open `coverage/index.html` to inspect coverage by file. The SonarCloud workflow reads `coverage/lcov.info`.

## :gem: Website

<a href="https://gamlaslussen.se/"><img src="img/example.png"></a>

## :heart: Acknowledgments

- **City of Stockholm** — panoramas and laser scans from [Digitala Stadsmuseet, Slussen i 3D](https://digitalastadsmuseet.stockholm.se/fotoweb/archives/5031-F%C3%B6r-utvecklare-Slussen-i-3D/).
- **Mari Lorentzi and Per Olgarsson** — [Slussen – 1935 års anläggning](https://stockholmskallan.stockholm.se/post/6567), Stockholm City Museum, 2005. The report provided plans and historical context for the map.
- **Holger Ellgaard** — [16 photographs from Wikimedia Commons](database/archive.json), resized for the site and thumbnails under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Barlow Condensed and DM Sans** — [font licenses](src/font/).

The [MIT license](LICENSE) covers the code. Check the City of Stockholm’s terms for redistributing the panoramas before publishing them.

## :handshake: Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## :mega: Issues or Suggestions

Any issues or suggestions, please [create an issue on Github](https://github.com/bellmano/OldSlussen3D/issues).

## :coffee: Buy me a coffee

Donations are welcome to appreciate my work and to keep this project alive, but isn't required at all.

<a href="https://ko-fi.com/bellmano"><img src="img/bellmano-kofi.jpg" width="50%"></a>
