// Слой всплывающих меню внутри ориентира страницы: содержимое вне ориентиров axe считает
// нарушением (правило region). Слой ставит каркас, меню рисуются в нём через портал.

export const popupLayerId = "popup-layer";

/** Элемент слоя; без каркаса — `null`, тогда меню рисуется в `body`. */
export const popupLayer = () => document.getElementById(popupLayerId);
