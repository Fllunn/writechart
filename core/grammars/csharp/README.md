# Грамматика C#

Источник — [tree-sitter-c-sharp v0.24.0](https://github.com/tree-sitter/tree-sitter-c-sharp/tree/d4bbe18103c3380c6454085e589d2610938da142) под лицензией MIT. Браузерный воркер и тесты ядра загружают один и тот же WASM.

Сборка проверена с Tree-sitter CLI 0.27.2 и WASI SDK 34.0. CLI скачивает SDK при первом запуске. Замените `<grammar-dir>` на абсолютный путь к этой папке.

```sh
git clone https://github.com/tree-sitter/tree-sitter-c-sharp.git
cd tree-sitter-c-sharp
git checkout --detach d4bbe18103c3380c6454085e589d2610938da142
tree-sitter build --wasm --output "<grammar-dir>/tree-sitter-c_sharp.wasm"
shasum -a 256 "<grammar-dir>/tree-sitter-c_sharp.wasm"
```

SHA-256: `e137386fcdfc2562a058f8048c76ab77b0663a318cb62d8026cd4d2e94944231`.
