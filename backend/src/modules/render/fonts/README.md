# Шрифты PNG на сервере

`@resvg/resvg-js` рисует PNG только этими файлами: системные шрифты не загружаются, поэтому картинка не зависит от сервера.

| Файл | Шрифт | Источник | Лицензия |
|---|---|---|---|
| `tinos-latin-400.ttf`, `tinos-latin-ext-400.ttf`, `tinos-cyrillic-400.ttf`, `tinos-cyrillic-ext-400.ttf`, `tinos-greek-400.ttf` | Tinos Regular, наборы знаков как на сайте | `@fontsource/tinos` 5.3.0, файлы `files/tinos-<набор>-400-normal.woff` | SIL OFL 1.1, [`LICENSE-tinos.txt`](LICENSE-tinos.txt) |
| `noto-sans-math-400.ttf` | Noto Sans Math Regular: `√ ∛ ⌈ ⌉ ⌊ ⌋` | `@fontsource/noto-sans-math` 5.3.1, `files/noto-sans-math-latin-400-normal.woff` | SIL OFL 1.1, [`LICENSE-noto-sans-math.txt`](LICENSE-noto-sans-math.txt) |

Файлы TTF — те же WOFF 1.0 с распакованными таблицами (zlib): глифы и метрики не менялись, шрифт не переименован. Те же шрифты рисуют схему на сайте, поэтому PNG сервера совпадает с PNG сайта по ширине строк.

Обновить: распаковать WOFF новой версии пакета тем же способом и поменять версии в таблице.
