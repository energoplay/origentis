# Локальные файлы OCR

Origentis использует [Tesseract.js 6.0.1](https://github.com/naptha/tesseract.js/releases/tag/v6.0.1) и браузерное ядро [tesseract.js-core 6.0.0](https://github.com/naptha/tesseract.js-core/releases/tag/v6.0.0). Браузер загружает только один вариант LSTM (обычный либо SIMD), а также три языковые модели из [tessdata_fast 4.1.0](https://github.com/tesseract-ocr/tessdata_fast/tree/4.1.0): bel, rus, eng. Все файлы лежат на том же домене, что и приложение; распознавание не отправляет изображения или текст в сеть. Использование внешнего поиска регулируется отдельно.

Файлы исходного npm-дистрибутива:
- `ocr-tesseract-6.0.1.min.js`: `package/dist/tesseract.min.js` из `https://registry.npmjs.org/tesseract.js/-/tesseract.js-6.0.1.tgz`.
- `ocr-tesseract-worker-6.0.1.min.js`: `package/dist/worker.min.js` из того же архива.
- `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`: файлы с теми же именами из `https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-6.0.0.tgz`. WASM встроен в эти JS; файлы `.wasm` не требуются.
- `{bel,eng,rus}.traineddata.gz`: соответствующие файлы `.traineddata` из релиза tessdata_fast, сжатые `gzip -n -9`.

Лицензии и уведомления: `LICENSE-Tesseract*.txt`. Проверка байтов: `sha256sum --check OCR-ASSETS.sha256`. Первый запуск OCR загружает около 9 МиБ статических файлов при отсутствии содержимого в кэше. Стандартные PDF с текстовым слоем не требуют моделей, если нет подозрительной области скана.

На большой странице изображение для OCR масштабируется до 4,5 Мп и 2400 пикселей по стороне. Для отдельных фото предел 20 МиБ, 24 Мп и 8000 пикселей по стороне до масштабирования. Плохое качество изображения, поворот, разметка, таблицы и смешанные слои могут уменьшать точность. Контроль браузерного OCR на PDF из 18 страниц, включая 16 сканов и страницу с совпадением: `CHROMIUM=/полный/путь/к/chromium node tests/large-scan.cjs`. С `RUN_CANCELLATION=1` проверяются отмена и повторный запуск; с `WITH_UNREADABLE=1` — отказ от публикации общего процента при непрочитанной странице. Для теста нужны Playwright, Python, Pillow и ReportLab. Ограничения веб-версии: до 180 страниц PDF, до 20 МиБ, до 12 минут на OCR, до 15 минут на всю проверку.
