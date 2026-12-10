# HTML RVM

HTML RVM — независимая браузерная виртуальная машина Модели Отношений (Relation Model VM). **Приняты ограниченные профили ядра R0/E1/E2, Natural JSON и контекстного исполнения; завершены PC3 (исторический корпус), PC4 (естественная исполняемая проекция), V4/V5 (экспериментальные носители) и PJ-E (контекстные проекции).** Полный production VM и окончательный выбор носителя ещё не приняты. [Текущий план и свидетельства](docs/ROADMAP.md).

## Единая MO Studio

**[Открыть HTML RVM](https://netkeep80.github.io/html_rvm/)** — Natural JSON, асеть дуплетов, контекст E/O/R/S, действительные Run/Step в поддерживаемых профилях, рефлексия J1/E1 и контекстное исполнение PC2, сравнительные примеры PC4. Дуплет обладает собственной идентичностью; B/E могут адресовать другие отношения. Это ограниченная исследовательская реализация, не полный production VM и не выбор окончательного носителя.

Старые пользовательские маршруты перенаправляются в единую Studio. Исторические тесты S1A и R0/V1–V3 сохранены в репозитории и запускаются в изолированном тестовом пакете, но не публикуются как альтернативный интерфейс. [План миграции](docs/UNIFIED-STUDIO-MIGRATION.md).

## Версия проекта

**Версия в формате `XX.YY`**: `XX` — авторски принятая совместимая архитектура, `YY` — число merge в `main` с момента её принятия (`XX.00` — сам архитектурный baseline). Номер автоматически вычисляется из истории Git при публикации сайта — его не нужно менять вручную. **Текущая версия всегда показывается в шапке веб-панели и в [файле VERSION](https://netkeep80.github.io/html_rvm/VERSION).**

Проверить номер в полном Git-клоне на `main`: `npm run rvm:version`. [Полное правило и исторические контрольные точки](docs/VERSIONING.md).

## Назначение

Развивать МО в направлении унификации с МТС: сущности, first-class отношения, контексты исполнения, ссылки, программы как данные. Исторический jsonRVM/phprvm служит контрольным oracle в принятом объёме, не обязательной legacy-грамматикой или альтернативным production runtime. Не переносить зависимости от локальных файлов, PHP eval или C++ адресов памяти.

HTML RVM не реализует и не импортирует криптографию, криптоцепочки, физические адреса (ID,H) или HTML DBMS. Работа с JSON организована через DocumentPort/1, чтобы VM могла одинаково запускаться с MemoryDocumentProvider, обычным файловым провайдером и внешней DBMS.

**Принцип исполнения:** HTML RVM работает над отдельным временным изменяемым JSON-состоянием, инициализированным из неизменяемого снимка провайдера. Исполнение отношений может самомодифицировать этот JSON с высокой частотой; ни одно такое изменение само по себе не пишет в DBMS. Сохранение представляется отдельной явной сущностью/намерением Модели Отношений и проходит через доверенный хост с отдельной writer capability. Автоматической записи после каждого изменения или завершения исполнения нет.

HTML DBMS остаётся самостоятельной JSON-СУБД и не импортирует HTML RVM. Их сочетание обеспечивается необязательным внешним адаптером; Root Registry не является частью ядра VM.

## Состояние — 10.12.2026

- S0 и проект DocumentPort/1 приняты; S1A read-only MemoryDocumentProvider и отдельная рабочая JSON-модель реализованы. Полный writer и DBMS adapter не приняты.
- R0, E1/E2, J1, V1–V3 и PC2 Studio интегрированы в установленных границах. Общие обязательства PC1/PC2 и D2–D4/A0 остаются открытыми.
- [PJ-A…D](https://github.com/netkeep80/html_rvm/issues/55) завершены в ограниченном объёме. [PC3](https://github.com/netkeep80/html_rvm/issues/61) — фактическое исполнение закреплённого исторического корпуса; универсальная совместимость не доказана.
- [PC4](https://github.com/netkeep80/html_rvm/issues/78) завершён после независимого аудита и авторской приёмки. Сопоставимые модели и точки входа: 17 518 → 15 758 байт minified UTF-8; все 15 исходных и вспомогательных файлов: 20 307 → 18 547 байт. Явные формы `$obj/$objref`, `$rel/$relref`, `$sub/$subref`; сохранены оговорённые семантические границы.
- [V4/V5](https://github.com/netkeep80/html_rvm/issues/84): V4-A принят и интегрирован; V5-A принят и интегрирован [PR #86](https://github.com/netkeep80/html_rvm/pull/86), ленивая материализация карт структурных отношений в экспериментальном носителе дала 23,61% сокращения удерживаемой JS heap при 10 000 элементах для aggregate и hybrid. Production runtime и default layout не изменены. Post-merge: SUCCESS 2/2, [contract](https://github.com/netkeep80/html_rvm/actions/runs/48558558484), [Pages](https://github.com/netkeep80/html_rvm/actions/runs/48558558443). V5-A завершён в утверждённом объёме; [итоговая фиксация](https://github.com/netkeep80/html_rvm/issues/84#issuecomment-7587978039). [V4/V5 закрыты по авторскому решению](https://github.com/netkeep80/html_rvm/issues/84#issuecomment-7588333715); дальнейшие оптимизации только при измеримом обосновании.
- Канонические требования — `requirements/*.rg.yaml`; пояснительные документы не заменяют authority. Миграция REQ-AUTH-001 интегрирована PR #14. RepoGuard выполняется в PR CI с закреплённой версией.
- [PJ-E](https://github.com/netkeep80/html_rvm/issues/88#issuecomment-7588912914) закрыт в исследованном объёме: одинаковые наблюдения, 910/2285 байт A/B, замена существующей ANet Memory не обоснована. Main d3332d79217fccb77ccddf72379dc985e9e9b840, Studio 01.49, оба postmerge workflow SUCCESS.
- [A0 R2](docs/ARCHITECTURE-A0.md) — принятая архитектурная основа, [трассировка 62 базовых + 38 исследовательских IDs](docs/A0-TRACEABILITY.md). [A0 завершён](https://github.com/netkeep80/html_rvm/issues/23#issuecomment-7591926259); [I1](https://github.com/netkeep80/html_rvm/issues/91) активен, единственное ядро C2 в реализации, ещё не принято. Кандидат I1 R3 подключает Studio только к существующему C2 worker, DATA отдельно, история — действительный trace, не Step. Реальный Step относится к I5; E1 export — модель без M/registry/cache. Studio 01.50 — публикация архитектуры, не готовый production runtime. DocumentPort writer, интеграция HTML DBMS, прикладные сценарии кассы/склада и остаточные D2–D4/PC1/PC2 не завершены. Нет утверждения о полной математической эквивалентности МО/МТС, универсальной минимальности или production-готовности.

## Документы

- [A0 — кандидат единой архитектуры](docs/ARCHITECTURE-A0.md), [трассировка](docs/A0-TRACEABILITY.md)
- [Принятый S0 baseline и границы](docs/ARCHITECTURE.md)
- [DocumentPort/1 — проект контракта](docs/DOCUMENT-PORT-1.md)
- [Требования и трассировка](docs/REQUIREMENTS.md)
- [Roadmap, acceptance и gaps](docs/ROADMAP.md)
- [TypeScript declaration (draft)](ports/document-port.d.ts)
- [S0 — авторская приёмка и initial RepoGuard gap](docs/BOOTSTRAP-ACCEPTANCE.md)
- [S1A — read-only MemoryProvider и временная рабочая JSON-модель (Draft)](docs/S1A-MEMORY.md)
- [S1A JSON Lab — тестовая веб-среда GitHub Pages](docs/S1A-PAGES.md)
- [Версионирование XX.YY по merge-коммитам main](docs/VERSIONING.md)
- [S1A.1 — модель UI-черновиков, snapshot и before/after](docs/S1A-UX.md)

## Основания

- https://github.com/netkeep80/jsonRVM — первоначальная МО и VM
- https://github.com/netkeep80/phprvm — веб-эксперимент МО
- https://github.com/netkeep80/html_dbms — независимое версионируемое JSON-хранилище
- https://github.com/netkeep80/repo-guard — независимый причинный compiler требований

## Изменения

Режим: ISSUE-FIRST → узкий Draft PR → CI + RepoGuard → независимый аудит точных BASE/HEAD/TREE → отдельная авторская приёмка → merge. Успех CI никогда сам по себе не даёт авторской приёмки.
