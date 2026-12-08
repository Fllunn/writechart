# Грамматика Pascal

Источник — [Isopod/tree-sitter-pascal](https://github.com/Isopod/tree-sitter-pascal/tree/3a274dce7346b7d5e3238ff7450e0a45c0701d78), коммит `3a274dce7346b7d5e3238ff7450e0a45c0701d78`, лицензия MIT. Файл `tree-sitter-pascal.wasm` используют браузерный воркер и тесты ядра.

В исходной грамматике программа без заголовка разбирается как набор объявлений, а точка после `end` становится ошибкой. Патч разрешает опциональный заголовок прямо в грамматике, поэтому позиции в дереве соответствуют исходному тексту.

Воспроизведение с Tree-sitter CLI 0.27.2 и WASI SDK 34.0 (CLI скачивает SDK при первой сборке). В командах замени `<grammar-dir>` на абсолютный путь к `core/grammars/pascal` в Writechart. SHA-256 проверенной сборки: `6b7ef86f6713c46c9ab97d15c6eab9988f25b69751a2eaeab45b9c4935a6d9c6`.

```sh
git clone https://github.com/Isopod/tree-sitter-pascal.git
cd tree-sitter-pascal
git checkout --detach 3a274dce7346b7d5e3238ff7450e0a45c0701d78
git apply "<grammar-dir>/optional-program-header.patch"
tree-sitter generate
tree-sitter build --wasm --output "<grammar-dir>/tree-sitter-pascal.wasm"
```
