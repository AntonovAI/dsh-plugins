window.__ModuleLoader__.load({
  id: 'dsh-workspaces-plus-instructions',
  factory(require) {
    const { createElement: h, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } = require('react');
    const ID = 'dsh-workspaces-plus-instructions';
    const API = '/workspaces-plus/api/instructions';
    const SOURCES_API = '/workspaces-plus/api/sources';
    const SOURCES_DIR = 'sources';
    const MAX_SOURCE_BYTES = 16 * 1024 * 1024;
    const SKILLS_API = '/workspaces-plus/api/skills';
    const HOOKS_API = '/workspaces-plus/api/hooks';
    const HOOK_SCRIPTS_DIR = '.dsh/workspaces-plus/hooks/scripts';
    const MAX_HOOK_BYTES = 256 * 1024;
    const HOOK_EVENTS = [
      'turn-completed', 'turn-failed', 'file-tool-succeeded',
      'session/created', 'agent/inbox/inserted', 'turn/start', 'turn/end',
      'agent/assistant-stream', 'assistant/message', 'tools/result', 'subagent/start', 'subagent/end',
      'agent/pre-step', 'tools/pre-execute', 'tools/execute', 'tools/post-execute', 'agent/turn-stopping',
    ];
    const HOOK_STATUSES = ['unbound', 'enabled', 'needs-confirmation'];
    const PREVIEW_HOOK_EVENTS = {
      'agent/pre-step': { input: 'stepInput', actions: ['context', 'replaceMessage', 'blockStep'], block: 'blockStep' },
      'tools/pre-execute': { input: 'toolInput', actions: ['pass', 'blockTool', 'ask'], block: 'blockTool', filter: true },
      'tools/post-execute': { input: 'toolResult', actions: ['context', 'replaceOutput'], filter: true },
      'agent/turn-stopping': { input: 'turnInput', actions: ['anotherStep'], waitOnly: true },
    };
    const PREFERENCES_API = '/workspaces-plus/api/preferences';
    const MEMORY_API = '/workspaces-plus/api/memory';
    const MEMORY_INSTRUCTION_BYTES = 4096;
    const MEMORY_TEXT_BYTES = 64 * 1024;
    const PERMISSION_PRESETS = ['read-only', 'workspace-write', 'danger-full-access'];
    const OVERLAY = 'shell.overlay';
    const MENU_ICON_SLOT = 'contextMenu.icon';
    const SETTINGS_ICON = `${ID}.settings`;
    const NARROW_SETTINGS = '(max-width: 767px)';
    const SETTINGS_TABS = [
      { id: 'general', icon: 'settings-outline-medium' },
      { id: 'skills', icon: 'skill-outline-medium' },
      { id: 'hooks', icon: 'code-outline-medium' },
      { id: 'memory', icon: 'database-outline-medium' },
      { id: 'tools', icon: 'code-outline-medium' },
      { id: 'mcp', icon: 'mcp' },
    ];
    const narrowSettings = () => window.matchMedia(NARROW_SETTINGS);
    function subscribeSettingsWidth(listener) {
      const media = narrowSettings();
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    }
    const isNarrowSettings = () => narrowSettings().matches;
    const MAX_TEXT_BYTES = 1024 * 1024;
    const MAX_ARCHIVE_BYTES = 20 * 1024 * 1024;
    const SKILLS_WRITE_TIMEOUT_MS = 60_000;
    const TIMEOUT_MS = 15_000;

    const en = {
      settings: 'Settings', settingsTitle: 'Workspace settings', settingsTabs: 'Workspace settings sections',
      'tabs.general': 'General', 'tabs.skills': 'Skills', 'tabs.hooks': 'Hooks', 'tabs.memory': 'Memory', 'tabs.tools': 'Tools', 'tabs.mcp': 'MCP',
      defaultMode: 'Default access mode', modeHint: 'New sessions only. Cannot allow more access than the profile default.', inheritMode: 'Use Harness default',
      'mode.read-only': 'Read only', 'mode.workspace-write': 'Workspace write', 'mode.danger-full-access': 'Full access',
      prefsLoading: 'Loading workspace options…', prefsFailed: 'Could not load or save workspace options.',
      prefsConflict: 'Workspace options changed elsewhere. Review your choices before saving again.',
      unsaved: 'Unsaved workspace settings',
      beforeClosing: 'Save or cancel your changes before closing settings.',
      instructions: 'Instructions', workspaceName: 'Name', nameSaved: 'Name saved.',
      nameFailed: 'Could not change the workspace name.', nameConflict: 'A workspace with this name already exists.',
      nameRequired: 'Enter a workspace name.', savingSettings: 'Saving settings…',
      sources: 'Sources', sourcesAdd: '+ Add', sourcesEmpty: 'No source files.', sourcesLoading: 'Loading sources…',
      sourcesWorking: 'Updating sources…', sourcesOpen: 'Open', sourcesDownload: 'Download', sourcesDelete: 'Delete',
      sourcesSizeLocale: 'en', sourcesByte: 'B', sourcesKilobyte: 'kB', sourcesMegabyte: 'MB',
      sourceAdded: 'Added', sourceDeleted: 'Deleted',
      sourcesDeleteQuestion: 'Delete “{name}” from this workspace?', sourcesOpenFailed: 'Could not open the preview. Try downloading the file.',

      sourcesUnavailable: 'Could not read or update sources. Check the list before trying again.',
      'sources.error.access-denied': 'Only the Harness owner can manage sources.',
      'sources.error.source-exists': 'A file with this name already exists.',
      'sources.error.source-conflict': 'The file changed on disk. Check the updated card and try again.',
      'sources.error.source-not-found': 'The file is no longer in this workspace.',
      'sources.error.source-too-large': 'Files must be 16 MiB or smaller.',
      'sources.error.invalid-request': 'This file name or request is not supported.',
      'sources.error.unsupported-file': 'The file or folder is not supported.',
      'sources.error.too-many-sources': 'Too many files in the sources folder. Remove some before adding more.',
      'sources.error.busy': 'Sources are busy. Try again shortly.',
      save: 'Save', saved: 'Instructions saved.',
      cancel: 'Cancel', close: 'Close', retry: 'Try again', loading: 'Loading instructions…',
      saving: 'Saving instructions…', checking: 'Checking the file on disk…', check: 'Check file on disk',
      latest: 'Current file on disk', latestMissing: 'The current file does not exist.',
      latestEmpty: 'The current file is empty or contains only whitespace.',
      review: 'Compare the current file with your draft. Merge any changes you want to keep into your draft, then use the current revision before saving again.',
      moved: 'The file path has changed. Copy your draft if you want to keep it, then close and reopen the editor for the new path.',
      accept: 'Use current revision and keep draft', matched: 'The file on disk now matches your save.',
      'error.invalid-request': 'Harness could not process the request.',
      'error.access-denied': 'Only the Harness owner can edit instructions, and Harness must have access to the file.',
      'error.workspace-not-found': 'This workspace is no longer registered.',
      'error.directory-unavailable': 'The workspace folder is unavailable on the Harness host.',
      'error.directory-changed': 'The workspace folder changed while the request was running.',
      'error.unsupported-file': 'AGENTS.md is not a supported regular file.',
      'error.invalid-encoding': 'AGENTS.md is not valid UTF-8.',
      'error.file-too-large': 'AGENTS.md cannot exceed 1 MiB in UTF-8.',
      'error.instructions-conflict': 'The file changed on disk. Your draft was not saved.',
      'error.unavailable': 'Harness could not read or update instructions. Check the connection and try again.',
      'error.timeout': 'Harness did not return the file in time.',
      'error.result-unknown': 'Harness did not confirm the save. Check the file on disk before trying again.',
    };
    const ru = {
      settings: 'Настройки', settingsTitle: 'Настройки рабочей области', settingsTabs: 'Разделы настроек рабочей области',
      'tabs.general': 'Общие', 'tabs.skills': 'Навыки', 'tabs.hooks': 'Хуки', 'tabs.memory': 'Память', 'tabs.tools': 'Инструменты', 'tabs.mcp': 'MCP',
      defaultMode: 'Режим доступа по умолчанию', modeHint: 'Для новых сессий. Не расширяет доступ, заданный в профиле.', inheritMode: 'Как в Harness',
      'mode.read-only': 'Только чтение', 'mode.workspace-write': 'Запись в рабочей области', 'mode.danger-full-access': 'Полный доступ',
      prefsLoading: 'Загружаем настройки рабочей области…', prefsFailed: 'Не удалось прочитать или сохранить настройки рабочей области.',
      prefsConflict: 'Настройки изменились в другом окне. Проверьте свой выбор перед повторным сохранением.',
      unsaved: 'Есть несохранённые настройки рабочей области',
      beforeClosing: 'Сохраните или отмените изменения, прежде чем закрыть настройки.',
      instructions: 'Инструкции', workspaceName: 'Название', nameSaved: 'Название сохранено.',
      nameFailed: 'Не удалось изменить название рабочей области.', nameConflict: 'Рабочая область с таким названием уже есть.',
      nameRequired: 'Введите название рабочей области.', savingSettings: 'Сохраняем настройки…',
      sources: 'Источники', sourcesAdd: '+ Добавить', sourcesEmpty: 'Нет файлов.', sourcesLoading: 'Загружаем список источников…',
      sourcesWorking: 'Обновляем источники…', sourcesOpen: 'Открыть', sourcesDownload: 'Скачать', sourcesDelete: 'Удалить',
      sourcesSizeLocale: 'ru', sourcesByte: 'Б', sourcesKilobyte: 'КБ', sourcesMegabyte: 'МБ',
      sourceAdded: 'Добавлен', sourceDeleted: 'Удалён',
      sourcesDeleteQuestion: 'Удалить «{name}» из рабочей области?', sourcesOpenFailed: 'Не удалось открыть просмотр. Попробуйте скачать файл.',

      sourcesUnavailable: 'Не удалось прочитать или обновить источники. Проверьте список перед повтором.',
      'sources.error.access-denied': 'Управлять источниками может только владелец Harness.',
      'sources.error.source-exists': 'Файл с таким именем уже есть.',
      'sources.error.source-conflict': 'Файл изменился на диске. Проверьте обновлённую карточку и повторите действие.',
      'sources.error.source-not-found': 'Файла больше нет в рабочей области.',
      'sources.error.source-too-large': 'Размер файла не должен превышать 16 МиБ.',
      'sources.error.invalid-request': 'Это имя файла или запрос не поддерживается.',
      'sources.error.unsupported-file': 'Такой файл или папка не поддерживается.',
      'sources.error.too-many-sources': 'В папке источников слишком много файлов. Удалите часть файлов перед загрузкой.',
      'sources.error.busy': 'Источники заняты другой операцией. Повторите попытку.',
      save: 'Сохранить', saved: 'Инструкции сохранены.',
      cancel: 'Отмена', close: 'Закрыть', retry: 'Повторить', loading: 'Загружаем инструкции…',
      saving: 'Сохраняем инструкции…', checking: 'Проверяем файл на диске…', check: 'Проверить файл на диске',
      latest: 'Текущий файл на диске', latestMissing: 'На диске сейчас нет этого файла.',
      latestEmpty: 'Текущий файл пуст или содержит только пробельные символы.',
      review: 'Сравните файл на диске с черновиком. Внесите в черновик изменения, которые хотите сохранить, затем примите текущую версию перед сохранением.',
      moved: 'Путь к файлу изменился. Если черновик нужно сохранить, скопируйте его. Затем закройте и снова откройте редактор для нового пути.',
      accept: 'Принять текущую версию, не меняя черновик', matched: 'Текст на диске теперь совпадает с тем, что вы сохранили.',
      'error.invalid-request': 'Harness не смог обработать запрос.',
      'error.access-denied': 'Редактировать инструкции может только владелец Harness. Самому Harness нужен доступ к файлу.',
      'error.workspace-not-found': 'Это рабочее пространство больше не зарегистрировано.',
      'error.directory-unavailable': 'Папка рабочего пространства недоступна на компьютере, где запущен Harness.',
      'error.directory-changed': 'Папка рабочего пространства изменилась во время запроса.',
      'error.unsupported-file': 'AGENTS.md не является поддерживаемым обычным файлом.',
      'error.invalid-encoding': 'Файл AGENTS.md не в корректной кодировке UTF-8.',
      'error.file-too-large': 'Размер AGENTS.md не должен превышать 1 МиБ в UTF-8.',
      'error.instructions-conflict': 'Файл на диске изменился. Ваш черновик не сохранён.',
      'error.unavailable': 'Harness не смог прочитать или обновить инструкции. Проверьте подключение и повторите попытку.',
      'error.timeout': 'Harness не вернул файл вовремя.',
      'error.result-unknown': 'Harness не подтвердил сохранение. Проверьте файл на диске перед повторной попыткой.',
    };
    Object.assign(en, {
      'memory.runtimeHint': 'Adds the memory instructions and up to 100 lines from the start of the index to chats in this workspace. The full index stays in memory/MEMORY.md. The agent reads entries separately as needed. Turning memory off keeps the files; text already sent remains in chat history.',
      'memory.enableDraft': 'Save to start sending the memory instructions and index to the model.',
      'memory.disableDraft': 'Save to stop sending the memory instructions and index to the model.',
      'memory.component': 'The workspace memory component is unavailable. Existing files and settings are kept.',
      'memory.instruction': 'Instructions for using memory', 'memory.restore': 'Restore',
      'memory.instructionEmpty': 'Enter instructions or restore the default.', 'memory.instructionTooLong': 'Instructions must be 4 KiB or smaller.',
      'memory.entries': 'Memory entries', 'memory.all': 'All', 'memory.no-preview': 'Open a session in this workspace to preview the entry.', 'memory.add': '+ Add', 'memory.open': 'Open', 'memory.delete': 'Delete',
      'memory.refresh': 'Refresh', 'memory.empty': 'No memory entries.', 'memory.loading': 'Loading memory entries…',

      'memory.working': 'Updating memory…', 'memory.immediate': 'Changes to entries are saved separately from workspace settings.',
      'memory.indexStale': 'memory/MEMORY.md does not match the entries.', 'memory.rebuild': 'Rebuild index', 'memory.rebuilt': 'Index rebuilt.',
      'memory.title': 'Title', 'memory.description': 'Short description', 'memory.name': 'File name', 'memory.text': 'Markdown',
      'memory.type': 'Entry type', 'memory.selectType': 'Choose an entry type',
      'memory.type.user': 'User', 'memory.type.feedback': 'Feedback', 'memory.type.project': 'Project', 'memory.type.reference': 'Reference',
      'memory.typeHint.user': 'Profile and preferences.', 'memory.typeHint.feedback': 'Corrections and proven ways of working.',
      'memory.typeHint.project': 'Project context, decisions, and constraints.', 'memory.typeHint.reference': 'Pointers to external sources.',
      'memory.newEntry': 'New memory entry', 'memory.saveEntry': 'Save entry',
      'memory.entryToggle': 'Use in memory', 'memory.entryEnabled': 'Entry enabled', 'memory.entryDisabled': 'Entry disabled',
      'memory.entryToggled': 'Entry state saved.',
      'memory.finishDraft': 'Save or cancel the new entry before turning off memory.',
      'memory.fixInstruction': 'Correct or restore the instructions before turning off memory.',
      'memory.saveEnableFirst': 'Save to enable changes to memory entries.',
      'memory.saved': 'Entry saved.', 'memory.deleted': 'Entry deleted.', 'memory.partial': 'The change was made, but the index could not be updated. Check the refreshed list and rebuild the index.',
      'memory.deleteQuestion': 'Delete “{name}” from memory? This cannot be undone.', 'memory.keep': 'Keep entry',
      'memory.draftHint': 'Save or cancel the new entry before closing settings.',
      'memory.currentInstruction': 'Current saved instruction',


      'memory.issue.metadata': 'Enter a nonempty, single-line title and description (up to 200 and 500 UTF-8 bytes).',
      'memory.issue.type': 'Choose an entry type.',
      'memory.issue.name': 'Use the selected type as the prefix, as in project-example.md. Use letters, numbers, underscores, dots or hyphens (up to 128 UTF-8 bytes).',
      'memory.issue.text': 'Enter Markdown text in valid UTF-8 (up to 64 KiB).',
      'memory.instructionEncoding': 'Instructions contain unsupported characters.',
      'memory.error.memory-unavailable': 'The workspace memory component is unavailable.',
      'memory.error.invalid-request': 'Harness could not process this memory request.',
      'memory.error.access-denied': 'Harness does not have permission to access these memory files.',
      'memory.error.workspace-not-found': 'This workspace is no longer registered.',
      'memory.error.directory-unavailable': 'The workspace folder is unavailable on the Harness host.',
      'memory.error.directory-changed': 'The workspace folder changed. Close and reopen settings to continue.',
      'memory.error.unsupported-file': 'A memory file or folder is not supported.',
      'memory.error.memory-not-found': 'The entry is no longer in this workspace.',
      'memory.error.memory-exists': 'An entry with this file name already exists.',
      'memory.error.memory-conflict': 'The entry changed on disk. Check the current entry first.',
      'memory.error.memory-too-large': 'The memory entry exceeds the size limit.',
      'memory.error.file-too-large': 'The memory request exceeds the size limit.',
      'memory.error.too-many-memories': 'There are too many entries in the memory folder.',
      'memory.error.index-conflict': 'The index changed elsewhere. Refresh the list and review it before trying again.',
      'memory.error.index-unmanaged': 'memory/MEMORY.md contains text that is not part of a standard index. Move or rename that file, then rebuild the index.',
      'memory.error.index-too-large': 'memory/MEMORY.md is too large to update. Shorten it on disk, then refresh.',
      'memory.error.invalid-note': 'This entry has invalid YAML metadata or its type does not match the file name. Correct it on disk, then refresh.',
      'memory.error.invalid-encoding': 'A memory file is not valid UTF-8. Correct it on disk, then refresh.',
      'memory.error.busy': 'Memory is busy. Try again shortly.',
      'memory.error.unavailable': 'Harness could not read or update memory. Try again.',
      'memory.error.timeout': 'Harness did not return the memory files in time.',
      'memory.error.commit-unknown': 'Harness did not confirm the change. Check the refreshed list before trying again.',
    });
    Object.assign(ru, {
      'memory.runtimeHint': 'Добавляет в чаты этой рабочей области инструкцию по работе с памятью и до 100 строк с начала индекса. Полный индекс остаётся в memory/MEMORY.md. Агент читает фрагменты отдельно по необходимости. При отключении файлы сохраняются, а уже отправленный текст остаётся в истории чатов.',
      'memory.enableDraft': 'Сохраните настройки, чтобы начать передавать модели инструкцию и индекс памяти.',
      'memory.disableDraft': 'Сохраните настройки, чтобы прекратить передавать модели инструкцию и индекс памяти.',
      'memory.component': 'Компонент памяти недоступен. Существующие файлы и настройки сохраняются.',
      'memory.instruction': 'Инструкция по работе с памятью', 'memory.restore': 'Восстановить',
      'memory.instructionEmpty': 'Введите инструкцию или восстановите стандартную.', 'memory.instructionTooLong': 'Размер инструкции не должен превышать 4 КиБ.',
      'memory.entries': 'Фрагменты памяти', 'memory.all': 'Все', 'memory.no-preview': 'Откройте сессию в этой рабочей области, чтобы посмотреть фрагмент.', 'memory.add': '+ Добавить', 'memory.open': 'Открыть', 'memory.delete': 'Удалить',
      'memory.refresh': 'Обновить', 'memory.empty': 'Фрагментов памяти пока нет.', 'memory.loading': 'Загружаем фрагменты памяти…',

      'memory.working': 'Обновляем память…', 'memory.immediate': 'Изменения фрагментов сохраняются отдельно от настроек рабочей области.',
      'memory.indexStale': 'Индекс memory/MEMORY.md не соответствует фрагментам.', 'memory.rebuild': 'Пересобрать индекс', 'memory.rebuilt': 'Индекс пересобран.',
      'memory.title': 'Название', 'memory.description': 'Краткое описание', 'memory.name': 'Имя файла', 'memory.text': 'Markdown',
      'memory.type': 'Тип фрагмента', 'memory.selectType': 'Выберите тип фрагмента',
      'memory.type.user': 'Пользователь', 'memory.type.feedback': 'Обратная связь', 'memory.type.project': 'Проект', 'memory.type.reference': 'Ссылка',
      'memory.typeHint.user': 'Профиль и предпочтения.', 'memory.typeHint.feedback': 'Исправления и проверенные способы работы.',
      'memory.typeHint.project': 'Контекст проекта, решения и ограничения.', 'memory.typeHint.reference': 'Ссылки на внешние источники.',
      'memory.newEntry': 'Новый фрагмент памяти', 'memory.saveEntry': 'Сохранить фрагмент',
      'memory.entryToggle': 'Использовать в памяти', 'memory.entryEnabled': 'Фрагмент включён', 'memory.entryDisabled': 'Фрагмент выключен',
      'memory.entryToggled': 'Состояние фрагмента сохранено.',
      'memory.finishDraft': 'Сохраните или отмените новый фрагмент, прежде чем выключать память.',
      'memory.fixInstruction': 'Исправьте или восстановите инструкцию, прежде чем выключать память.',
      'memory.saveEnableFirst': 'Сохраните настройки, чтобы менять фрагменты памяти.',
      'memory.saved': 'Фрагмент сохранён.', 'memory.deleted': 'Фрагмент удалён.', 'memory.partial': 'Изменение внесено, но индекс не обновился. Проверьте обновлённый список и пересоберите индекс.',
      'memory.deleteQuestion': 'Удалить «{name}» из памяти? Это действие нельзя отменить.', 'memory.keep': 'Не удалять',
      'memory.draftHint': 'Сохраните или отмените новый фрагмент, прежде чем закрывать настройки.',
      'memory.currentInstruction': 'Текущая сохранённая инструкция',


      'memory.issue.metadata': 'Введите название и описание в одну строку (до 200 и 500 байт в UTF-8).',
      'memory.issue.type': 'Выберите тип фрагмента.',
      'memory.issue.name': 'Начните имя с выбранного типа, например project-example.md. Используйте буквы, цифры, подчёркивания, точки или дефисы (до 128 байт в UTF-8).',
      'memory.issue.text': 'Введите текст Markdown в UTF-8 размером до 64 КиБ.',
      'memory.instructionEncoding': 'Инструкция содержит неподдерживаемые символы.',
      'memory.error.memory-unavailable': 'Компонент памяти рабочей области недоступен.',
      'memory.error.invalid-request': 'Harness не смог обработать запрос к памяти.',
      'memory.error.access-denied': 'У Harness нет разрешения на доступ к этим файлам памяти.',
      'memory.error.workspace-not-found': 'Это рабочее пространство больше не зарегистрировано.',
      'memory.error.directory-unavailable': 'Папка рабочего пространства недоступна на компьютере, где запущен Harness.',
      'memory.error.directory-changed': 'Папка рабочего пространства изменилась. Закройте и снова откройте настройки.',
      'memory.error.unsupported-file': 'Такой файл или папка памяти не поддерживается.',
      'memory.error.memory-not-found': 'Фрагмента больше нет в этой рабочей области.',
      'memory.error.memory-exists': 'Фрагмент с таким именем файла уже существует.',
      'memory.error.memory-conflict': 'Фрагмент изменился на диске. Сначала проверьте его текущую версию.',
      'memory.error.memory-too-large': 'Размер фрагмента превышает допустимый предел.',
      'memory.error.file-too-large': 'Размер запроса к памяти превышает допустимый предел.',
      'memory.error.too-many-memories': 'В папке памяти слишком много фрагментов.',
      'memory.error.index-conflict': 'Индекс изменился в другом месте. Обновите список и проверьте его перед повторной попыткой.',
      'memory.error.index-unmanaged': 'В memory/MEMORY.md есть текст, не входящий в стандартный индекс. Переместите или переименуйте этот файл, затем пересоберите индекс.',
      'memory.error.index-too-large': 'Файл memory/MEMORY.md слишком большой. Сократите его на диске и обновите список.',
      'memory.error.invalid-note': 'У фрагмента некорректные метаданные YAML или тип не соответствует имени файла. Исправьте файл на диске и обновите список.',
      'memory.error.invalid-encoding': 'Один из файлов памяти не в UTF-8. Исправьте кодировку на диске и обновите список.',
      'memory.error.busy': 'Память занята другой операцией. Повторите попытку чуть позже.',
      'memory.error.unavailable': 'Harness не смог прочитать или обновить память. Повторите попытку.',
      'memory.error.timeout': 'Harness не вернул файлы памяти вовремя.',
      'memory.error.commit-unknown': 'Harness не подтвердил изменение. Проверьте обновлённый список перед повторной попыткой.',
    });
    Object.assign(en, {
      'skills.install': '+ Add', 'skills.archive': 'Skill ZIP archive',
      'skills.newSessions': 'For new sessions', 'skills.local': 'Local', 'skills.inherited': 'Inherited',
       'skills.limit': 'Loading limit for managing local skills: 512.',
      'skills.treeUnavailable': 'File tree unavailable.',

      'skills.empty': 'No skills available.', 'skills.loading': 'Loading skills…',
      'skills.refreshing': 'Refreshing skills…', 'skills.uploading': 'Uploading… {percent}%',
      'skills.validating': 'Checking the archive…', 'skills.replacing': 'Replacing the skill…',
      'skills.updating': 'Saving skill settings…',
      'skills.installed': 'Skill installed.', 'skills.replaced': 'Skill replaced.',
      'skills.shadowed': 'The local copy was saved, but DSH selected another skill with the same name.',
      'skills.replace': 'Replace', 'skills.keep': 'Keep installed skill',
      'skills.replaceQuestion': 'Replace the installed skill “{name}”?',
      'skills.model': 'Model invocation', 'skills.human': 'Invoke with {command}',
      'skills.open': 'Open skill files', 'skills.opening': 'Opening in Workspace Files…',
      'skills.expand': 'Show skill settings', 'skills.collapse': 'Hide skill settings',
      'skills.status.both': 'Model and command invocation enabled',
      'skills.status.model': 'Only model invocation enabled',
      'skills.status.command': 'Only command invocation enabled',
      'skills.status.neither': 'Both invocation methods disabled',
      'skills.author': 'Author: {value}', 'skills.version': 'Version: {value}',
      'skills.delete': 'Delete', 'skills.keepFile': 'Keep skill', 'skills.deleting': 'Deleting the skill…', 'skills.deleted': 'Skill deleted.',
      'skills.deleteFolder': 'Delete “{name}” and all files in its folder? This cannot be undone.',
      'skills.deleteFile': 'Delete the skill file for “{name}”? This cannot be undone.',
      'skills.error.open-failed': 'Could not open the skill in Workspace Files. Open a session in this workspace and try again.',

      'skills.incomplete': 'Some skills could not be checked.',
      'skills.error.catalog-unavailable': 'The skill catalog for new sessions is unavailable.',
      'skills.error.invalid-request': 'Harness could not process the skills request.',
      'skills.error.access-denied': 'Harness does not have permission to access these skills.',
      'skills.error.workspace-not-found': 'This workspace is no longer registered.',
      'skills.error.directory-changed': 'The workspace folder changed. Close and reopen the editor to continue.',
      'skills.error.directory-unavailable': 'The workspace folder is unavailable on the Harness host.',
      'skills.error.skill-conflict': 'The skill changed on disk or its name conflicts with another entry. Review the current list and try again.',
      'skills.error.skill-not-found': 'The skill is no longer in this workspace.',
      'skills.error.invalid-archive': 'Use a readable ZIP archive containing exactly one skill.',
      'skills.error.invalid-skill': 'SKILL.md is missing or invalid. Check its YAML, name, description, and invocation flags.',
      'skills.error.archive-too-large': 'The ZIP archive or its contents exceed the size limits. ZIP uploads are limited to 20 MiB.',
      'skills.error.unsupported-file': 'The skill contains an unsupported file or path.',
      'skills.error.replacement-expired': 'Replacement confirmation expired. Choose the ZIP again.',
      'skills.error.busy': 'Harness is already processing a skill request. Try again shortly.',
      'skills.error.timeout': 'Harness did not return the skill list in time.',
      'skills.error.result-unknown': 'Harness did not confirm the change. Check the current skill list before retrying.',
      'skills.error.unavailable': 'Harness could not read or update skills. Try again.',
    });
    Object.assign(ru, {
      'skills.install': '+ Добавить', 'skills.archive': 'ZIP-архив скилла',
      'skills.newSessions': 'Для новых сессий', 'skills.local': 'Локальные', 'skills.inherited': 'Унаследованные',
       'skills.limit': 'Ограничение на загрузку локальных навыков для управления: 512.',
      'skills.treeUnavailable': 'Дерево файлов недоступно.',

      'skills.empty': 'Нет доступных навыков.', 'skills.loading': 'Загружаем скиллы…',
      'skills.refreshing': 'Обновляем список скиллов…', 'skills.uploading': 'Загрузка… {percent}%',
      'skills.validating': 'Проверяем архив…', 'skills.replacing': 'Заменяем скилл…',
      'skills.updating': 'Сохраняем настройки скилла…',
      'skills.installed': 'Скилл установлен.', 'skills.replaced': 'Скилл заменён.',
      'skills.shadowed': 'Локальная копия сохранена, но DSH выбрал другой навык с таким же именем.',
      'skills.replace': 'Заменить', 'skills.keep': 'Не заменять',
      'skills.replaceQuestion': 'Заменить установленный скилл «{name}»?',
      'skills.model': 'Вызов моделью', 'skills.human': 'Вызов командой {command}',
      'skills.open': 'Открыть файлы скилла', 'skills.opening': 'Открываем в файлах рабочей области…',
      'skills.expand': 'Показать настройки скилла', 'skills.collapse': 'Скрыть настройки скилла',
      'skills.status.both': 'Доступен вызов моделью и командой',
      'skills.status.model': 'Доступен только вызов моделью',
      'skills.status.command': 'Доступен только вызов командой',
      'skills.status.neither': 'Оба способа вызова отключены',
      'skills.author': 'Автор: {value}', 'skills.version': 'Версия: {value}',
      'skills.delete': 'Удалить', 'skills.keepFile': 'Не удалять', 'skills.deleting': 'Удаляем скилл…', 'skills.deleted': 'Скилл удалён.',
      'skills.deleteFolder': 'Удалить скилл «{name}» и все файлы в его папке? Это действие нельзя отменить.',
      'skills.deleteFile': 'Удалить файл скилла «{name}»? Это действие нельзя отменить.',
      'skills.error.open-failed': 'Не удалось открыть скилл в файлах рабочей области. Откройте сеанс в этой области и повторите попытку.',

      'skills.incomplete': 'Не удалось проверить некоторые навыки.',
      'skills.error.catalog-unavailable': 'Каталог навыков для новых сессий недоступен.',
      'skills.error.invalid-request': 'Harness не смог обработать запрос к скиллам.',
      'skills.error.access-denied': 'Нет разрешения на доступ к этим скиллам.',
      'skills.error.workspace-not-found': 'Это рабочее пространство больше не зарегистрировано.',
      'skills.error.directory-changed': 'Папка рабочего пространства изменилась. Закройте и снова откройте редактор.',
      'skills.error.directory-unavailable': 'Папка рабочего пространства недоступна на компьютере, где запущен Harness.',
      'skills.error.skill-conflict': 'Скилл изменился на диске или его имя совпадает с другой записью. Проверьте текущий список и повторите попытку.',
      'skills.error.skill-not-found': 'Скилла больше нет в этом рабочем пространстве.',
      'skills.error.invalid-archive': 'Нужен читаемый ZIP-архив с одним скиллом.',
      'skills.error.invalid-skill': 'Файл SKILL.md отсутствует или некорректен. Проверьте YAML, название, описание и настройки вызова.',
      'skills.error.archive-too-large': 'Архив или его содержимое превышает допустимый размер. Лимит загрузки ZIP — 20 МиБ.',
      'skills.error.unsupported-file': 'Скилл содержит неподдерживаемый файл или путь.',
      'skills.error.replacement-expired': 'Подтверждение замены устарело. Выберите ZIP снова.',
      'skills.error.busy': 'Harness уже выполняет операцию со скиллом. Повторите попытку чуть позже.',
      'skills.error.timeout': 'Harness не вернул список скиллов вовремя.',
      'skills.error.result-unknown': 'Harness не подтвердил изменение. Проверьте текущий список скиллов перед повторной попыткой.',
      'skills.error.unavailable': 'Harness не смог прочитать или обновить скиллы. Повторите попытку.',
    });
    Object.assign(en, {
      'hooks.add': '+ Add', 'hooks.file': 'Shell script (.sh)', 'hooks.empty': 'No hook scripts.',
      'hooks.loading': 'Loading hooks…', 'hooks.updating': 'Updating hooks…', 'hooks.refresh': 'Refresh',
      'hooks.snapshot': 'Refresh to check for changes on disk.',
      'hooks.feedback.added': 'Added “{name}” (disabled).', 'hooks.feedback.enabled': 'Enabled “{name}”.',
      'hooks.feedback.disabled': 'Disabled “{name}”.', 'hooks.feedback.deleted': 'Deleted “{name}”.',
      'hooks.immediate': 'Hook changes are saved immediately. Select an event to enable an uploaded script.',
      'hooks.consent': 'Enabled scripts run automatically. Harness does not wait for them, and they cannot change or block events. Busy hooks skip new triggers. Enable only scripts you trust.',
      'hooks.no-events': 'The Harness host offers no supported hook events.',
      'hooks.event': 'Event', 'hooks.select-event': 'No event',
      'hooks.event.turn-completed': 'After the response completes successfully',
      'hooks.event.turn-failed': 'After a response error',
      'hooks.event.file-tool-succeeded': 'After a successful file-editing tool call',
      'hooks.event.session/created': 'When a live session opens (read-only)',
      'hooks.event.agent/inbox/inserted': 'When a message enters the agent inbox',
      'hooks.event.turn/start': 'When a turn starts',
      'hooks.event.turn/end': 'When a turn ends',
      'hooks.event.agent/assistant-stream': 'On an assistant stream event',
      'hooks.event.assistant/message': 'When an assistant message is recorded',
      'hooks.event.tools/result': 'When a tool result is finalized',
      'hooks.event.subagent/start': 'When a subagent starts',
      'hooks.event.subagent/end': 'When a subagent finishes',
      'hooks.event.agent/pre-step': 'When the agent prepares a step',
      'hooks.event.tools/pre-execute': 'When a tool call is checked',
      'hooks.event.tools/execute': 'When a tool is dispatched',
      'hooks.event.tools/post-execute': 'After a tool dispatch attempt',
      'hooks.event.agent/turn-stopping': 'When the agent is about to end a turn',
      'hooks.file-tool-note': 'A successful tool call does not guarantee that the file changed.',
      'hooks.stream-note': 'The response stream includes start, chunk, and end frames.',
      'hooks.open': 'Open script', 'hooks.no-preview': 'Open a session in this workspace to preview the script.', 'hooks.delete': 'Delete',
      'hooks.delete-question': 'Delete “{name}” from this workspace? This cannot be undone.',
      'hooks.status.unbound': 'Disabled', 'hooks.status.enabled': 'Enabled',
      'hooks.status.needs-confirmation': 'Needs confirmation',
      'hooks.needs-confirmation-note': 'Review the changed script, then select an event again.',
      'hooks.error.unavailable': 'Hooks are unavailable on this Harness host.',
      'hooks.error.access-denied': 'Harness does not have permission to manage these hooks.',
      'hooks.error.workspace-not-found': 'This workspace is no longer registered.',
      'hooks.error.directory-unavailable': 'The workspace folder is unavailable on the Harness host.',
      'hooks.error.directory-changed': 'The workspace folder changed. Reload the hook list before trying again.',
      'hooks.error.invalid-request': 'Harness could not process the hook request.',
      'hooks.error.invalid-encoding': 'The script must be valid UTF-8.',
      'hooks.error.invalid-config': 'Harness could not read the hook configuration.',
      'hooks.error.unsupported-file': 'Choose a .sh shell script.',
      'hooks.error.script-too-large': 'The script must be 256 KiB or smaller.',
      'hooks.error.script-exists': 'A script with this name already exists.',
      'hooks.error.hooks-conflict': 'The hooks changed. Reload the list and review it before trying again.',
      'hooks.error.script-not-found': 'The script is no longer in this workspace. Reload the hook list.',
      'hooks.error.too-many-scripts': 'Keep no more than 32 files in .dsh/workspaces-plus/hooks/scripts/ and refresh the list.',
      'hooks.error.busy': 'Harness is already updating hooks. Try again shortly.',
      'hooks.error.timeout': 'Harness did not return the hook list in time.',
      'hooks.error.result-unknown': 'Harness did not confirm the change. Reload the list before trying again.',
    });
    Object.assign(ru, {
      'hooks.add': '+ Добавить', 'hooks.file': 'Скрипт оболочки (.sh)', 'hooks.empty': 'Нет скриптов для хуков.',
      'hooks.loading': 'Загружаем хуки…', 'hooks.updating': 'Обновляем хуки…', 'hooks.refresh': 'Обновить',
      'hooks.snapshot': 'Обновите список, чтобы проверить изменения на диске.',
      'hooks.feedback.added': 'Скрипт «{name}» добавлен и пока отключён.', 'hooks.feedback.enabled': 'Скрипт «{name}» включён.',
      'hooks.feedback.disabled': 'Скрипт «{name}» отключён.', 'hooks.feedback.deleted': 'Скрипт «{name}» удалён.',
      'hooks.immediate': 'Изменения хуков сохраняются сразу. Чтобы включить загруженный скрипт, выберите событие.',
      'hooks.consent': 'Включённые скрипты запускаются автоматически. Harness не ждёт их завершения, и они не могут изменить или заблокировать события. Пока хуки заняты, новые срабатывания пропускаются. Включайте только скрипты, которым доверяете.',
      'hooks.no-events': 'В этом экземпляре Harness нет поддерживаемых событий для хуков.',
      'hooks.event': 'Событие', 'hooks.select-event': 'Без события',
      'hooks.event.turn-completed': 'После успешного завершения ответа',
      'hooks.event.turn-failed': 'После ошибки ответа',
      'hooks.event.file-tool-succeeded': 'После успешного вызова инструмента правки файлов',
      'hooks.event.session/created': 'При появлении живой сессии (только чтение)',
      'hooks.event.agent/inbox/inserted': 'При добавлении сообщения во входящие агента',
      'hooks.event.turn/start': 'При начале хода',
      'hooks.event.turn/end': 'При завершении хода',
      'hooks.event.agent/assistant-stream': 'При событии потока ответа',
      'hooks.event.assistant/message': 'При записи сообщения ассистента',
      'hooks.event.tools/result': 'При получении итогового результата инструмента',
      'hooks.event.subagent/start': 'При запуске субагента',
      'hooks.event.subagent/end': 'При завершении работы субагента',
      'hooks.event.agent/pre-step': 'При подготовке шага агента',
      'hooks.event.tools/pre-execute': 'При проверке вызова инструмента',
      'hooks.event.tools/execute': 'При запуске инструмента',
      'hooks.event.tools/post-execute': 'После попытки выполнения инструмента',
      'hooks.event.agent/turn-stopping': 'Когда агент готов завершить ход',
      'hooks.file-tool-note': 'Успешный вызов инструмента не гарантирует, что файл изменился.',
      'hooks.stream-note': 'В потоке ответа есть отдельные события начала, фрагментов и конца.',
      'hooks.open': 'Открыть скрипт', 'hooks.no-preview': 'Откройте сессию в этой рабочей области, чтобы посмотреть скрипт.', 'hooks.delete': 'Удалить',
      'hooks.delete-question': 'Удалить «{name}» из рабочей области? Это действие нельзя отменить.',
      'hooks.status.unbound': 'Отключён', 'hooks.status.enabled': 'Включён',
      'hooks.status.needs-confirmation': 'Требуется подтверждение',
      'hooks.needs-confirmation-note': 'Проверьте изменённый скрипт, затем выберите событие заново.',
      'hooks.error.unavailable': 'Хуки недоступны на этом экземпляре Harness.',
      'hooks.error.access-denied': 'У Harness нет разрешения управлять этими хуками.',
      'hooks.error.workspace-not-found': 'Эта рабочая область больше не зарегистрирована.',
      'hooks.error.directory-unavailable': 'Папка рабочей области недоступна на компьютере, где запущен Harness.',
      'hooks.error.directory-changed': 'Папка рабочей области изменилась. Обновите список хуков перед повтором.',
      'hooks.error.invalid-request': 'Harness не смог обработать запрос к хукам.',
      'hooks.error.invalid-encoding': 'Скрипт должен быть в кодировке UTF-8.',
      'hooks.error.invalid-config': 'Harness не смог прочитать настройки хуков.',
      'hooks.error.unsupported-file': 'Выберите скрипт оболочки с расширением .sh.',
      'hooks.error.script-too-large': 'Размер скрипта не должен превышать 256 КиБ.',
      'hooks.error.script-exists': 'Скрипт с таким именем уже есть.',
      'hooks.error.hooks-conflict': 'Хуки изменились. Обновите и проверьте список перед повтором.',
      'hooks.error.script-not-found': 'Скрипта больше нет в рабочей области. Обновите список хуков.',
      'hooks.error.too-many-scripts': 'Оставьте не больше 32 файлов в .dsh/workspaces-plus/hooks/scripts/ и обновите список.',
      'hooks.error.busy': 'Harness уже обновляет хуки. Повторите попытку чуть позже.',
      'hooks.error.timeout': 'Harness не вернул список хуков вовремя.',
      'hooks.error.result-unknown': 'Harness не подтвердил изменение. Обновите список перед повтором.',
    });
    const blank = (text) => !text.trim();
    const textareaText = (text) => text.replace(/\r\n?/g, '\n');
    const hasSnapshot = (value) => typeof value?.text === 'string' && typeof value.exists === 'boolean'
      && (value.exists || value.text === '') && typeof value.revision === 'string' && value.revision.length > 0
      && typeof value.path === 'string' && value.path.length > 0;

    async function request(workspaceId, signal, update) {
      const deadline = AbortSignal.timeout(TIMEOUT_MS);
      const reading = update === undefined;
      try {
        const response = await fetch(reading ? `${API}?${new URLSearchParams({ workspaceId })}` : API, {
          method: reading ? 'GET' : 'PUT', signal: AbortSignal.any([signal, deadline]),
          cache: 'no-store', credentials: 'same-origin',
          ...(reading ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, ...update }) }),
        });
        if (response.status === 401 || response.status === 403) return { error: 'access-denied' };
        if (response.status === 409) {
          // Both a stale file revision and a changed workspace directory can be 409s.
          const body = await response.json().catch(() => null);
          if (deadline.aborted) return { error: reading ? 'timeout' : 'result-unknown' };
          return { error: body?.error === 'directory-changed' ? 'directory-changed' : 'instructions-conflict' };
        }
        if (response.status === 413) return { error: 'file-too-large' };
        const body = await response.json();
        if (response.ok && hasSnapshot(body)) return { file: body };
        if (!response.ok && typeof body?.error === 'string' && Object.hasOwn(en, `error.${body.error}`)) {
          return { error: !reading && body.error === 'unavailable' ? 'result-unknown' : body.error };
        }
      } catch {
        // A transport failure during a PUT does not tell us whether the Host wrote the file.
        if (reading && deadline.aborted) return { error: 'timeout' };
      }
      return { error: reading ? 'unavailable' : 'result-unknown' };
    }

    const skillsURL = (path, workspaceId) => `${SKILLS_API}${path}?${new URLSearchParams({ workspaceId })}`;
    const skillError = (reason) => typeof reason === 'string' && Object.hasOwn(en, `skills.error.${reason}`);
    const namedSkill = (row) => typeof row?.id === 'string' && row.id.length > 0
      && typeof row.name === 'string' && row.name.length > 0;
    const completeSkill = (row) => namedSkill(row) && typeof row.description === 'string'
      && typeof row.disableModelInvocation === 'boolean' && typeof row.userInvocable === 'boolean'
      && typeof row.revision === 'string' && row.revision.length > 0;
    const usableFilePath = (path) => typeof path === 'string' && path.isWellFormed()
      && !/[\\\x00-\x1f\x7f]/.test(path)
      && path.replace(/^\//, '').split('/').every((part) => part && part !== '.' && part !== '..');
    const editableSkill = (row) => row?.editable === true && namedSkill(row)
      && typeof row.revision === 'string' && row.revision.length > 0;
    const listedSkill = (row) => typeof row?.name === 'string' && row.name.length > 0
      && typeof row.description === 'string' && typeof row.source === 'string' && typeof row.provider === 'string'
      && typeof row.invocation?.modelInvocable === 'boolean' && typeof row.invocation.userInvocable === 'boolean'
      && ['local', 'inherited'].includes(row.origin) && (editableSkill(row) || row.editable === false);
    const skillPreviewPath = (row) => usableFilePath(row.path) && row.path.startsWith('/') ? row.path : null;
    const fileSegment = name => typeof name === 'string' && !name.includes('/') && usableFilePath(name);
    function skillDocumentPath(skill, relativeFile) {
      const primary = skillPreviewPath(skill);
      if (!primary || relativeFile === undefined) return primary;
      if (!skill.tree || typeof relativeFile !== 'string' || !relativeFile.split('/').every(fileSegment)) return null;
      const boundary = primary.lastIndexOf('/') + 1;
      if (skill.tree.kind === 'file') return relativeFile === primary.slice(boundary) ? primary : null;
      return primary.slice(0, boundary) + relativeFile;
    }
    const fallbackError = (reading) => reading ? 'unavailable' : 'result-unknown';
    const displayText = (value) => typeof value === 'string' && value.trim() ? value : null;

    async function openSkillDocument({ sidebar, workspaceUI, workspaceId, activeSession, rows, workspacePath, sessionIds = [], archivedIds = [], docPath, signal, allowCreate = true,
      afterCommit = () => new Promise(resolve => setTimeout(resolve, 50)) }) {
      signal.throwIfAborted();
      if (!sidebar?.mounted || !workspaceId || !workspacePath || !usableFilePath(docPath)) throw new Error('Workspace Files is unavailable');
      const isCurrent = (id) => !signal.aborted && sidebar.mounted.getSnapshot() === id;
      const matches = (id) => id !== undefined && !archivedIds.includes(id) && rows[id]?.cwd === workspacePath
        && (allowCreate || sessionIds.includes(id));
      const open = (id) => {
        if (!isCurrent(id)) throw new Error('The active session changed');
        const address = `dsh-resource://file/session/${encodeURIComponent(id)}/${docPath.split('/').map(encodeURIComponent).join('/')}`;
        sidebar.openResource(address, { destination: 'sidebar' });
      };
      async function verifyVisible(id) {
        if (typeof sidebar.isExpanded !== 'function') return;
        await afterCommit();
        signal.throwIfAborted();
        if (!isCurrent(id)) throw new Error('The active session changed');
        if (!sidebar.isExpanded()) throw new Error('Files panel is not visible');
      }
      if (matches(activeSession) && isCurrent(activeSession)) { open(activeSession); return verifyVisible(activeSession); }
      let id = sessionIds.find((sessionId) => matches(sessionId) && !archivedIds.includes(sessionId));
      if (id && typeof workspaceUI?.openSession === 'function') {
        workspaceUI.openSession(id);
      } else {
        id = undefined;
        if (!allowCreate || !workspaceUI?.openWorkspace) throw new Error('Workspace navigation is unavailable');
        await workspaceUI.openWorkspace(workspaceId, (sessionId) => {
          signal.throwIfAborted();
          id = sessionId;
        });
      }
      if (!id || !isCurrent(id)) throw new Error('The active session changed');
      // The selected session's right-bar store is mounted by React after navigation.
      // Retry only while that same session is still on screen.
      for (let attempt = 0; ; attempt++) {
        try { open(id); break; }
        catch (error) {
          if (attempt === 9 || !isCurrent(id)) throw error;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }
      return verifyVisible(id);
    }

    function openWorkspaceSkill({ skill, relativeFile, workspaceId, workspaces, ...options }) {
      const workspace = workspaces.find((row) => row.workspaceId === workspaceId);
      return openSkillDocument({ ...options, workspaceId, workspacePath: workspace?.path,
        sessionIds: workspace?.sessionIds, docPath: skillDocumentPath(skill, relativeFile) });
    }

    function skillReply(status, body, reading = false) {
      if (status >= 200 && status < 300) return { body };
      if (status === 401 || status === 403) return { error: 'access-denied' };
      if (status === 413) return { error: 'archive-too-large' };
      if (status === 409 && body?.error === 'skill-exists' && namedSkill(body.skill)
        && typeof body.replacementToken === 'string' && body.replacementToken) {
        return { replacement: { name: body.skill.name, id: body.skill.id, token: body.replacementToken } };
      }
      if (skillError(body?.error) && (reading || body.error !== 'unavailable')) return { error: body.error };
      return { error: fallbackError(reading) };
    }

    async function skillRequest(path, method, workspaceId, signal, data) {
      const reading = method === 'GET';
      const deadline = AbortSignal.timeout(reading || (method === 'DELETE' && path === '/replace') ? TIMEOUT_MS : SKILLS_WRITE_TIMEOUT_MS);
      try {
        const res = await fetch(reading ? skillsURL(path, workspaceId) : `${SKILLS_API}${path}`, {
          method, signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
          cache: 'no-store', credentials: 'same-origin',
          ...(reading ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, ...data }) }),
        });
        const body = await res.json().catch(() => null);
        if (deadline.aborted) return { error: reading ? 'timeout' : 'result-unknown' };
        return skillReply(res.status, body, reading);
      } catch {
        return { error: reading && deadline.aborted ? 'timeout' : fallbackError(reading) };
      }
    }

    function uploadSkill(workspaceId, file, signal, progress) {
      return new Promise((resolve) => {
        let xhr;
        let finished = false;
        function finish(result) {
          if (finished) return;
          finished = true;
          signal.removeEventListener('abort', abort);
          resolve(result);
        }
        function abort() {
          xhr?.abort();
          finish({ error: 'result-unknown' });
        }
        if (signal.aborted) { finish({ error: 'result-unknown' }); return; }
        try {
          xhr = new XMLHttpRequest();
          xhr.open('POST', skillsURL('/import', workspaceId));
          xhr.timeout = SKILLS_WRITE_TIMEOUT_MS;
          xhr.responseType = 'json';
          xhr.setRequestHeader('Content-Type', 'application/zip');
          xhr.upload.onprogress = (event) => {
            if (!finished && !signal.aborted) progress(Math.min(100, Math.round(100 * event.loaded / (event.lengthComputable && event.total > 0 ? event.total : file.size))));
          };
          xhr.upload.onload = () => { if (!finished && !signal.aborted) progress(null); };
          xhr.onload = () => finish(skillReply(xhr.status, xhr.response));
          xhr.onerror = xhr.onabort = xhr.ontimeout = () => finish({ error: 'result-unknown' });
          signal.addEventListener('abort', abort, { once: true });
          xhr.send(file);
        } catch { finish({ error: 'result-unknown' }); }
      });
    }

    function createSkills() {
      const listeners = new Set();
      let current;
      let state = null;
      function publish(next) {
        state = next;
        for (const listener of listeners) listener();
      }
      const patch = (opening, fields) => { if (current === opening) publish({ ...state, ...fields }); };
      const dropToken = (opening, replacement) => {
        if (replacement) void skillRequest('/replace', 'DELETE', opening.workspaceId, null, { replacementToken: replacement.token });
      };
      function close() {
        if (!current) return;
        const opening = current;
        current = undefined;
        opening.controller.abort();
        dropToken(opening, state.replacement);
        publish(null);
      }
      async function refresh() {
        const opening = current;
        if (!opening || state.loading) return;
        patch(opening, { loading: true, listError: null });
        let result;
        let revision;
        do {
          revision = opening.revision;
          result = await skillRequest('', 'GET', opening.workspaceId, opening.controller.signal);
          if (current !== opening) return;
          // A concurrent confirmed mutation must not be overwritten by an older list.
        } while (opening.revision !== revision);
        const catalog = result.body?.catalog;
        if (catalog?.status === 'ready' && typeof catalog.complete === 'boolean' && Array.isArray(catalog.skills) && catalog.skills.every(listedSkill)) {
          patch(opening, { loading: false, items: catalog.skills, complete: catalog.complete, treeGeneration: state.treeGeneration + 1 });
        } else patch(opening, { loading: false, listError: result.error ?? 'catalog-unavailable' });
      }
      function confirmMutation(opening, fields, id) {
        opening.revision++;
        const rows = new Map(state.rows);
        rows.delete(id);
        patch(opening, { ...fields, rows });
        return refresh();
      }
      const refreshOnError = (error) => ['skill-conflict', 'skill-not-found', 'result-unknown'].includes(error);
      async function finishImport(opening, result, replacing) {
        if (current !== opening) { dropToken(opening, result.replacement); return; }
        if (!replacing && result.replacement) {
          patch(opening, { importing: null, replacement: result.replacement });
          return;
        }
        if (completeSkill(result.body?.skill)) {
          const id = replacing ? state.replacement.id : undefined;
          const installed = result.body.skill;
          await confirmMutation(opening, { importing: null, replacement: null, feedback: replacing ? 'replaced' : 'installed' }, id);
          if (current === opening && !state.loading && !state.listError && state.items?.some((item) => item.name === installed.name && item.origin === 'inherited')) {
            patch(opening, { feedback: 'shadowed' });
          }
        } else {
          const importError = result.error ?? 'result-unknown';
          dropToken(opening, state.replacement);
          patch(opening, { importing: null, replacement: null, importError });
          if (refreshOnError(importError)) await refresh();
        }
      }
      return {
        getSnapshot: () => state,
        isMutating: () => Boolean(state?.importing || state?.deleting || (state && Array.from(state.rows.values()).some((row) => row.busy))),
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
        open(workspaceId) {
          if (current?.workspaceId === workspaceId) return;
          close();
          current = { workspaceId, controller: new AbortController(), revision: 0 };
          publish({ items: null, complete: false, treeGeneration: 0,
            loading: false, listError: null, importing: null, deleting: null,
            importError: null, feedback: null, replacement: null, rows: new Map() });
          void refresh();
        },
        close, refresh,
        async readTree(skill, dir, signal) {
          const opening = current;
          const items = state?.items;
          const revision = opening?.revision;
          if (!opening || !state.complete || !items?.includes(skill) || !skill.tree) return { error: 'unavailable' };
          const deadline = AbortSignal.timeout(TIMEOUT_MS);
          const io = AbortSignal.any([opening.controller.signal, deadline, signal]);
          const stale = () => current !== opening || opening.revision !== revision || state.items !== items || signal.aborted;
          try {
            const query = new URLSearchParams({ workspaceId: opening.workspaceId, name: skill.name, key: skill.tree.key, dir });
            const response = await fetch(`${SKILLS_API}/tree?${query}`, { method: 'GET', signal: io, credentials: 'same-origin', cache: 'no-store' });
            const value = await response.json();
            if (stale()) return null;
            if (deadline.aborted) return { error: 'timeout' };
            if (response.ok && typeof value?.truncated === 'boolean' && Array.isArray(value.entries) && value.entries.length <= 1024
              && value.entries.every(row => fileSegment(row?.name) && ['file', 'directory'].includes(row.type))) return value;
            return { error: skillError(value?.error) ? value.error : 'unavailable' };
          } catch {
            return stale() ? null : { error: deadline.aborted ? 'timeout' : 'unavailable' };
          }
        },
        async import(file) {
          const opening = current;
          if (!opening || state.importing || state.deleting || state.replacement || !file) return;
          const importError = file.size > MAX_ARCHIVE_BYTES ? 'archive-too-large' : file.size === 0 ? 'invalid-archive' : null;
          if (importError) { patch(opening, { importError, feedback: null }); return; }
          patch(opening, { importing: { phase: 'uploading', percent: 0 }, importError: null, feedback: null });
          const result = await uploadSkill(opening.workspaceId, file, opening.controller.signal, (percent) => {
            patch(opening, { importing: percent === null ? { phase: 'validating' } : { phase: 'uploading', percent } });
          });
          await finishImport(opening, result, false);
        },
        cancelReplacement() {
          const opening = current;
          if (!opening || !state.replacement || state.importing) return;
          dropToken(opening, state.replacement);
          patch(opening, { replacement: null, importError: null });
        },
        async replace() {
          const opening = current;
          if (!opening || !state.replacement || state.importing || state.rows.get(state.replacement.id)?.busy) return;
          const replacementToken = state.replacement.token;
          patch(opening, { importing: { phase: 'replacing' }, importError: null, feedback: null });
          const result = await skillRequest('/replace', 'POST', opening.workspaceId, opening.controller.signal, { replacementToken });
          await finishImport(opening, result, true);
        },
        async remove(id, revision) {
          const opening = current;
          const row = state?.items?.find((item) => item.id === id);
          if (!opening || state.loading || state.listError || state.importing || state.deleting || state.replacement || state.rows.get(id)?.busy
            || !editableSkill(row) || row.revision !== revision) return;
          const setRow = (fields, action) => {
            const rows = new Map(state.rows);
            if (action) rows.set(id, action); else rows.delete(id);
            patch(opening, { ...fields, rows });
          };
          setRow({ deleting: id, feedback: null }, { busy: true });
          const result = await skillRequest('', 'DELETE', opening.workspaceId, opening.controller.signal, { id, revision });
          if (current !== opening) return;
          if (result.body?.deleted === true) {
            // Do not guess which definition the registry will choose after deletion.
            await confirmMutation(opening, { deleting: null, items: state.items.filter((item) => !item.editable || item.id !== id), feedback: 'deleted' }, id);
          } else {
            const error = result.error ?? 'result-unknown';
            setRow({ deleting: null }, { error });
            if (refreshOnError(error)) await refresh();
          }
        },
        async toggle(id, field, enabled) {
          const opening = current;
          if (!opening || state.loading || state.listError || typeof enabled !== 'boolean' || (field !== 'disableModelInvocation' && field !== 'userInvocable')
            || state.deleting || state.rows.get(id)?.busy || state.replacement?.id === id) return;
          const item = state.items?.find((row) => row.editable && row.id === id);
          if (!editableSkill(item)) return;
          const previous = field === 'disableModelInvocation' ? !item.invocation.modelInvocable : item.invocation.userInvocable;
          if (previous === enabled) return;
          function setRowState(value) {
            const rows = new Map(state.rows);
            if (value) rows.set(id, value);
            else rows.delete(id);
            patch(opening, { rows });
          }
          setRowState({ busy: true });
          const result = await skillRequest('', 'PATCH', opening.workspaceId, opening.controller.signal,
            { id, revision: item.revision, [field]: enabled });
          if (current !== opening) return;
          if (completeSkill(result.body?.skill) && result.body.skill.id === id) {
            await confirmMutation(opening, {}, id);
          } else {
            const error = result.error ?? 'result-unknown';
            setRowState({ error });
            if (refreshOnError(error)) await refresh();
          }
        },
      };
    }

    const isHookRevision = (value) => typeof value === 'string' && value.length > 0;
    function hookList(body) {
      if (!isHookRevision(body?.revision) || !Array.isArray(body.events) || !Array.isArray(body.scripts)
        || !body.scripts.every((row) => typeof row?.name === 'string' && row.name.endsWith('.sh')
          && isHookRevision(row.revision) && (row.event === null || HOOK_EVENTS.includes(row.event))
          && HOOK_STATUSES.includes(row.status))
        || new Set(body.scripts.map(({ name }) => name)).size !== body.scripts.length) return null;
      return { revision: body.revision, scripts: body.scripts, events: HOOK_EVENTS.filter((event) => body.events.includes(event)) };
    }

    async function hookRequest(workspaceId, lifetime, method, data) {
      const reading = method === 'GET';
      const uploading = method === 'POST';
      const deadline = AbortSignal.timeout(TIMEOUT_MS);
      try {
        const url = reading || uploading ? `${HOOKS_API}?${new URLSearchParams({ workspaceId, ...(uploading ? { name: data.name } : {}) })}` : HOOKS_API;
        const response = await fetch(url, { method, signal: AbortSignal.any([lifetime, deadline]), cache: 'no-store', credentials: 'same-origin',
          ...(reading ? {} : { body: uploading ? data : JSON.stringify({ workspaceId, ...data }),
            headers: { 'Content-Type': uploading ? 'application/octet-stream' : 'application/json' } }) });
        const body = await response.json().catch(() => null);
        if (deadline.aborted) return { error: reading ? 'timeout' : 'result-unknown' };
        if (response.ok) {
          const list = hookList(body);
          if (list) return { list };
        } else {
          if (response.status === 401 || response.status === 403) return { error: 'access-denied' };
          if (response.status === 413) return { error: 'script-too-large' };
          if (typeof body?.error === 'string' && Object.hasOwn(en, `hooks.error.${body.error}`)) {
            return { error: !reading && body.error === 'unavailable' ? 'result-unknown' : body.error };
          }
          if ([404, 405, 501].includes(response.status)) return { error: 'unavailable' };
          if (response.status === 409) return { error: 'hooks-conflict' };
        }
      } catch { if (reading && deadline.aborted) return { error: 'timeout' }; }
      return { error: fallbackError(reading) };
    }

    const toolsCopy = [
      ['preset', 'Show tools for preset', 'Показать инструменты для пресета'],
      ['current', 'Current session', 'Текущая сессия'],
      ['default', 'Default for new sessions', 'По умолчанию для новых сессий'],
      ['hint', 'The preset changes only this list. Switches apply across presets in this workspace.', 'Пресет меняет только список. Переключатели действуют в этом пространстве для всех пресетов.'],
      ['refresh', 'Refresh', 'Обновить'], ['enabled', 'Enabled in this workspace', 'Включён в этом пространстве'],
      ['outside-preset', 'Unavailable in this preset', 'Недоступно в этом пресете'],
      ['session-owned', 'Managed by the session', 'Управляется сессией'],
      ['unavailable', 'Could not load tools', 'Не удалось загрузить инструменты'],
      ['presetUnavailable', 'Could not read the selected preset', 'Не удалось прочитать выбранный пресет'],
      ['loading', 'Loading tools…', 'Загружаем инструменты…'], ['saving', 'Saving…', 'Сохраняем…'],
      ['empty', 'No registered tools', 'Нет зарегистрированных инструментов'], ['noParameters', 'No parameters', 'Нет параметров'],
      ['required', 'required', 'обязательный'], ['optional', 'optional', 'необязательный'],
      ['parameters', 'Parameters', 'Параметры'], ['unknownType', 'any type', 'любой тип'],
      ['item', 'Array item', 'Элемент массива'], ['extra', 'Additional properties', 'Дополнительные свойства'],
      ['alternative', 'Option {index}', 'Вариант {index}'],
      ['tools-conflict', 'Settings changed in another window. Review the current value.', 'Настройку изменили в другом окне. Проверьте текущее значение.'],
      ['tools-readonly', 'This tool is no longer editable.', 'Этот инструмент больше нельзя менять.'],
      ['tools-apply-pending', 'Saved, but the setting could not be applied yet.', 'Настройка сохранена, но пока не применена.'],
      ['result-unknown', 'The result was not confirmed. Check the current setting before retrying.', 'Результат не подтверждён. Перед повтором проверьте текущее состояние.'],
      ['access-denied', 'Only the owner can manage tools.', 'Управлять инструментами может только владелец.'],
      ['save-failed', 'Could not save this tool setting.', 'Не удалось сохранить настройку инструмента.'],
    ];
    for (const [key, english, russian] of toolsCopy) { en[`tools.${key}`] = english; ru[`tools.${key}`] = russian; }
    const TOOLS_API = '/workspaces-plus/api/tools';
    const validPolicy = (policy) => Number.isSafeInteger(policy?.revision) && policy.revision >= 0
      && Array.isArray(policy.disabled) && policy.disabled.every(name => typeof name === 'string');
    const validTools = (view) => validPolicy(view?.policy) && Array.isArray(view.presets) && Array.isArray(view.rows)
      && (view.selectedPresetId === null || view.presets.some(row => row?.id === view.selectedPresetId))
      && view.presets.every(row => typeof row?.id === 'string' && typeof row.label === 'string' && ['ready', 'unavailable'].includes(row.status))
      && view.rows.every(row => typeof row?.name === 'string' && typeof row.description === 'string'
        && row.parameters && typeof row.parameters === 'object' && ['editable', 'outside-preset', 'session-owned', 'unavailable'].includes(row.mode));

    function createTools() {
      const listeners = new Set();
      let snapshot = null, lifetime, reading;
      const publish = (next) => { snapshot = next; for (const listener of listeners) listener(); };
      async function request(url, method, signal, data) {
        const deadline = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
        const response = await fetch(url, { method, cache: 'no-store', credentials: 'same-origin', signal: deadline,
          ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
        const body = await response.json().catch(() => null);
        return deadline.aborted ? { status: 0, ok: false } : { status: response.status, ok: response.ok, body };
      }
      async function load(presetId, keepError = false, retried = false) {
        if (!snapshot || snapshot.saving) return;
        reading?.abort();
        const token = reading = new AbortController();
        const { workspaceId, sessionId } = snapshot;
        const current = () => reading === token && !token.signal.aborted;
        publish({ ...snapshot, loading: true, ...(keepError ? {} : { error: null, errorName: null }) });
        let error = 'unavailable';
        try {
          const query = new URLSearchParams({ workspaceId, ...(sessionId ? { sessionId } : {}), ...(presetId ? { presetId } : {}) });
          const response = await request(`${TOOLS_API}?${query}`, 'GET', token.signal);
          if (!current()) return;
          if (response.ok && validTools(response.body)) {
            publish({ ...snapshot, view: response.body, loading: false, stale: false });
            return;
          }
          if (response.body?.error === 'tools-preset-not-found' && !retried) return load(undefined, keepError, true);
          if ([401, 403].includes(response.status)) error = 'access-denied';
        } catch { /* A closed or superseded read is ignored. */ }
        if (current()) publish({ ...snapshot, loading: false, stale: true, error: snapshot.error ?? error });
      }
      function close() {
        lifetime?.abort(); reading?.abort(); lifetime = reading = undefined;
        if (snapshot) publish(null);
      }
      return { subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }, getSnapshot: () => snapshot,
        open({ workspaceId, sessionId }) {
          if (snapshot?.workspaceId === workspaceId && snapshot.sessionId === sessionId) return load(snapshot.view?.selectedPresetId);
          close(); lifetime = new AbortController();
          publish({ workspaceId, sessionId, view: null, error: null, errorName: null, stale: false });
          return load();
        },
        selectPreset: (id) => load(id), refresh: () => load(snapshot?.view?.selectedPresetId), close,
        async setEnabled(name, enabled) {
          if (!snapshot?.view || snapshot.loading || snapshot.saving || snapshot.stale) return;
          const { workspaceId, sessionId, view } = snapshot;
          if (!view.selectedPresetId || !view.rows.some(row => row.name === name && row.mode === 'editable')) return;
          const token = lifetime;
          publish({ ...snapshot, saving: name, error: null, errorName: null });
          let error = 'result-unknown', saved, sessionOwned;
          try {
            const response = await request(TOOLS_API, 'PUT', token.signal, { workspaceId, ...(sessionId ? { sessionId } : {}),
              presetId: view.selectedPresetId, name, enabled, revision: view.policy.revision });
            if (response.ok && validPolicy(response.body?.policy)) {
              saved = response.body.policy;
              sessionOwned = response.body.sessionOwned === true;
              error = null;
            }
            else if ([401, 403].includes(response.status)) error = 'access-denied';
            else if (['tools-conflict', 'tools-readonly', 'tools-apply-pending'].includes(response.body?.error)) {
              error = response.body.error;
              if (error === 'tools-apply-pending' && validPolicy(response.body.policy)) saved = response.body.policy;
            } else if (response.status >= 400 && response.status < 500) error = 'save-failed';
          } catch { /* A missing answer never causes another PUT. */ }
          if (lifetime !== token || token.signal.aborted) return;
          publish({ ...snapshot, saving: null, error, errorName: error ? name : null,
            ...(saved ? { view: { ...snapshot.view, policy: saved,
              rows: sessionOwned ? snapshot.view.rows.map(row => row.name === name ? { ...row, mode: 'session-owned' } : row) : snapshot.view.rows } } : {}) });
          if (['result-unknown', 'tools-conflict', 'tools-readonly'].includes(error)) await load(view.selectedPresetId, true);
        },
      };
    }

    function ToolParameters({ schema, t, depth = 0 }) {
      if (!schema || typeof schema !== 'object' || depth > 64) return null;
      const required = Array.isArray(schema.required) ? schema.required : [];
      const fields = Object.entries(schema.properties ?? {}).map(([name, value]) => ({ name, value, required: required.includes(name) }));
      if (schema.items && typeof schema.items === 'object') fields.push(...(Array.isArray(schema.items) ? schema.items : [schema.items])
        .map((value, i) => ({ name: Array.isArray(schema.items) ? `${t('tools.item')} ${i + 1}` : t('tools.item'), value })));
      if (schema.additionalProperties && typeof schema.additionalProperties === 'object') fields.push({ name: t('tools.extra'), value: schema.additionalProperties });
      for (const kind of ['oneOf', 'anyOf', 'allOf']) if (Array.isArray(schema[kind])) schema[kind].forEach((value, i) => {
        fields.push({ name: t('tools.alternative', { index: i + 1 }), value });
      });
      if (!fields.length) return depth > 0 ? null : h('p', { className: 'wpi-note' }, t('tools.noParameters'));
      return h('dl', { className: 'wpi-grid wpi-tool-parameters' }, fields.map(({ name, value, required }, index) => {
        const type = Array.isArray(value?.type) ? value.type.join(' / ') : typeof value?.type === 'string' ? value.type : t('tools.unknownType');
        return h('div', { key: `${index}-${name}` },
          h('dt', null, h('code', { dir: 'auto' }, name), ` · ${type}`, required === undefined ? '' : ` · ${t(required ? 'tools.required' : 'tools.optional')}`),
          h('dd', { dir: 'auto' }, typeof value?.description === 'string' ? value.description : null,
            h(ToolParameters, { schema: value, t, depth: depth + 1 })));
      }));
    }

    function ToolCard({ row, state, controller, t }) {
      const id = useId();
      const [expanded, setExpanded] = useState(false);
      const editable = row.mode === 'editable';
      const checked = !state.view.policy.disabled.includes(row.name);
      const hint = editable ? null : t(`tools.${row.mode === 'unavailable' ? 'presetUnavailable' : row.mode}`);
      return h('li', { className: `wpi-skill-card wpi-grid${editable ? '' : ' wpi-skill-card-readonly'}` },
        h('div', { className: 'wpi-card-head' },
          h('button', { type: 'button', className: 'wpi-card-summary', 'aria-expanded': expanded, 'aria-controls': `${id}-parameters`,
            onClick: () => setExpanded(!expanded) },
            h('span', { className: 'wpi-skill-state', 'data-state': editable ? (checked ? 'enabled' : 'disabled') : undefined, 'aria-hidden': true }),
            h('span', { className: 'wpi-card-copy' }, h('span', { className: 'wpi-skill-name', dir: 'auto' }, row.name),
              h('span', { className: 'wpi-skill-description', dir: 'auto' }, row.description))),
          row.mode !== 'session-owned' && h(SkillSwitch, { label: t('tools.enabled'), name: row.name, checked, describedBy: hint ? `${id}-mode` : undefined,
            disabled: !editable || state.loading || state.stale || Boolean(state.saving) || state.view.selectedPresetId === null,
            onChange: (enabled) => controller.setEnabled(row.name, enabled) })),
        hint && h('p', { id: `${id}-mode`, className: 'wpi-note' }, hint),
        h('div', { id: `${id}-parameters`, className: 'wpi-card-controls', hidden: !expanded }, expanded && h('div', null,
          h('span', { className: 'wpi-note' }, t('tools.parameters')), h(ToolParameters, { schema: row.parameters, t }))),
        state.saving === row.name && h('p', { className: 'wpi-note', role: 'status' }, t('tools.saving')),
        state.errorName === row.name && h('p', { className: 'wpi-error', role: 'alert' }, t(`tools.${state.error}`)));
    }

    function ToolsSection({ state, controller, t }) {
      const id = useId();
      const view = state?.view;
      return h('section', { className: 'wpi-grid' },
        h('h3', { className: 'wpi-section-heading' }, t('tabs.tools')),
        h('p', { className: 'wpi-note' }, t('tools.hint')),
        h('div', { className: 'wpi-mode-row' },
          h('label', { htmlFor: `${id}-preset` }, t('tools.preset')),
          h('div', { className: 'wpi-actions' }, view && h('select', { id: `${id}-preset`, className: 'wpi-mode-select', value: view.selectedPresetId ?? '',
            disabled: Boolean(state.loading || state.saving), onChange: event => controller.selectPreset(event.target.value) },
            view.presets.map(preset => h('option', { key: preset.id, value: preset.id }, [preset.label,
              preset.isCurrent && t('tools.current'), preset.isDefault && t('tools.default')].filter(Boolean).join(' — ')))),
          h(Button, { small: true, disabled: !state || state.loading || Boolean(state.saving), onClick: controller.refresh }, t('tools.refresh')))),
        state?.loading && h('p', { className: 'wpi-note', role: 'status' }, t('tools.loading')),
        state?.error && (!state.errorName || !view?.rows.some(row => row.name === state.errorName))
          && h('p', { className: 'wpi-error', role: 'alert' }, t(`tools.${state.error}`)),
        view?.presets.find(p => p.id === view.selectedPresetId)?.status === 'unavailable'
          && h('p', { className: 'wpi-error', role: 'alert' }, t('tools.presetUnavailable')),
        view && (view.rows.length ? h('ul', { className: 'wpi-skill-list wpi-grid' }, view.rows.map(row => h(ToolCard, { key: row.name, row, state, controller, t })))
          : h('p', { className: 'wpi-note' }, t('tools.empty'))));
    }

    const hookPreviewCopy = {
      en: {
        notice: 'Prototype: demo hooks only. Changes are kept in this tab; scripts are not run.',
        mode: 'Run mode', 'mode.legacy': 'Run only', 'mode.wait': 'Wait for completion', 'mode.background': 'Run in background',
        filter: 'Tool filter', allTools: 'All tools, or names separated by commas', timeout: 'Timeout (seconds)',
        failure: 'On hook failure', 'failure.open': 'Continue under DSH rules', 'failure.block': 'Block the action', save: 'Save binding',
        receives: 'Script receives:', applies: 'Possible responses:', legacyNote: 'Runs in the background without event data or an applied response.',
        stepInput: 'New user messages and attachment references.', toolInput: 'Tool name and original arguments.',
        toolResult: 'Tool name, arguments, status and output.', turnInput: 'Latest response and continuation count.',
        context: 'Add context', replaceMessage: 'Replace message text for the model', blockStep: 'Block the step',
        pass: 'Continue to normal DSH checks', blockTool: 'Block the call', ask: 'Request approval',
        replaceOutput: 'Replace the text of a successful result', anotherStep: 'Request another step', laterContext: 'Add context to a future request',
      },
      ru: {
        notice: 'Прототип: только демоданные. Изменения остаются в этой вкладке браузера, скрипты не запускаются.',
        mode: 'Режим запуска', 'mode.legacy': 'Только запуск', 'mode.wait': 'Ждать завершения', 'mode.background': 'Работать в фоне',
        filter: 'Фильтр инструментов', allTools: 'Все инструменты или имена через запятую', timeout: 'Тайм-аут, сек.',
        failure: 'При сбое хука', 'failure.open': 'Продолжить по правилам DSH', 'failure.block': 'Заблокировать действие', save: 'Сохранить привязку',
        receives: 'Скрипт получит:', applies: 'Что может вернуть скрипт:', legacyNote: 'Фоновый запуск без данных события. Ответ скрипта не применяется.',
        stepInput: 'Новые сообщения пользователя и ссылки на вложения.', toolInput: 'Имя инструмента и исходные аргументы.',
        toolResult: 'Имя, аргументы, статус и вывод инструмента.', turnInput: 'Последний ответ и число автопродолжений.',
        context: 'Добавить контекст', replaceMessage: 'Заменить текст сообщения для модели', blockStep: 'Заблокировать шаг',
        pass: 'Продолжить по обычным правилам DSH', blockTool: 'Запретить вызов', ask: 'Запросить подтверждение',
        replaceOutput: 'Заменить текст успешного результата', anotherStep: 'Запросить ещё один шаг', laterContext: 'Добавить контекст к будущему запросу',
      },
    };
    for (const [dict, copy] of [[en, hookPreviewCopy.en], [ru, hookPreviewCopy.ru]]) {
      for (const [key, value] of Object.entries(copy)) dict[`hooks.preview.${key}`] = value;
    }

    function createHooks(preview = false) {
      const listeners = new Set();
      const previewRows = new Map();
      function demoList() {
        if (!previewRows.has(current.workspaceId)) previewRows.set(current.workspaceId, [
          { name: 'check-tool.sh', event: 'tools/pre-execute', status: 'enabled', revision: 'demo-1', mode: 'wait', filter: '', timeout: 5, failure: 'block' },
          { name: 'notify.sh', event: 'turn/end', status: 'enabled', revision: 'demo-2' },
        ]);
        return { scripts: previewRows.get(current.workspaceId), events: HOOK_EVENTS, revision: 'demo' };
      }
      let current;
      let state = null;
      function publish(next) {
        state = next;
        for (const listener of listeners) listener();
      }
      async function refresh() {
        const opening = current;
        if (!opening || state.loading || state.mutating) return;
        publish({ list: null, loading: true, mutating: false, error: null, confirmation: null, feedback: null });
        const { list, error } = preview ? { list: demoList() } : await hookRequest(opening.workspaceId, opening.controller.signal, 'GET');
        if (current === opening) publish({ ...state, list: list ?? null, loading: false, error: error ?? null });
      }
      function close() {
        if (!current) return;
        const opening = current;
        current = undefined;
        opening.controller.abort();
        publish(null);
      }
      const reloadRequired = ['hooks-conflict', 'script-not-found', 'script-exists', 'directory-changed', 'directory-unavailable',
        'workspace-not-found', 'access-denied', 'invalid-config', 'unavailable', 'result-unknown'];
      async function mutate(method, data) {
        const opening = current;
        publish({ ...state, mutating: true, error: null, confirmation: null, feedback: null });
        let list, error;
        if (preview) {
          const rows = demoList().scripts;
          if (method === 'POST' && rows.some((row) => row.name === data.name)) error = 'script-exists';
          else if (method === 'POST') previewRows.set(opening.workspaceId, [...rows,
            { name: data.name, revision: 'demo-upload', status: 'unbound', event: null }]);
          else if (method === 'DELETE') previewRows.set(opening.workspaceId, rows.filter((row) => row.name !== data.name));
          else previewRows.set(opening.workspaceId, rows.map((row) => row.name === data.name
            ? { ...row, ...data.settings, event: data.event, status: data.event ? 'enabled' : 'unbound' } : row));
          if (!error) list = demoList();
        } else ({ list, error } = await hookRequest(opening.workspaceId, opening.controller.signal, method, data));
        if (current !== opening) return;
        const row = list?.scripts.find((script) => script.name === data.name);
        // A fresh list may already reflect another disk change. Report only what it confirms.
        const kind = !list ? null : method === 'POST' ? (row?.status === 'unbound' ? 'added' : null)
          : method === 'DELETE' ? (!row ? 'deleted' : null)
            : data.event === null ? (row?.status === 'unbound' ? 'disabled' : null)
              : row?.status === 'enabled' && row.event === data.event ? 'enabled' : null;
        publish({ ...state, mutating: false, list: list ?? (reloadRequired.includes(error) ? null : state.list),
          error: error ?? null, feedback: kind ? { kind, name: data.name } : null });
      }
      function editable() { return Boolean(state?.list && !state.mutating); }
      function listedRow({ name, revision, scriptRevision }) {
        return editable() && state.list.revision === revision
          && state.list.scripts.find((script) => script.name === name && script.revision === scriptRevision);
      }
      return {
        preview,
        savePreview(target, event, settings) {
          if (!preview || !listedRow(target) || state.confirmation || (event && !state.list.events.includes(event))) return;
          return mutate('PUT', { ...target, event: event || null, settings });
        },
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
        getSnapshot: () => state,
        isMutating: () => state?.mutating === true,
        open(workspaceId) {
          if (current?.workspaceId === workspaceId) { void refresh(); return; }
          close();
          current = { workspaceId, controller: new AbortController() };
          publish({ list: null, loading: false, mutating: false, error: null, confirmation: null, feedback: null });
          void refresh();
        },
        close, refresh,
        upload(file) {
          if (!editable() || state.confirmation || !file) return;
          const error = !file.name.endsWith('.sh') ? 'unsupported-file' : file.size > MAX_HOOK_BYTES ? 'script-too-large' : null;
          if (error) { publish({ ...state, error, feedback: null }); return; }
          return mutate('POST', file);
        },
        setEvent(target, event) {
          const row = listedRow(target);
          if (!row || state.confirmation) return;
          if (event === null ? row.status === 'unbound' : !state.list.events.includes(event) || (row.status === 'enabled' && row.event === event)) return;
          return mutate('PUT', { ...target, event });
        },
        askDelete(target) {
          if (listedRow(target) && !state.confirmation) publish({ ...state, confirmation: target });
        },
        cancelDelete() {
          if (state?.confirmation) publish({ ...state, confirmation: null });
        },
        remove() {
          const target = state?.confirmation;
          if (target && listedRow(target)) return mutate('DELETE', target);
        },
      };
    }

    const memoryError = (reason) => Object.hasOwn(en, `memory.error.${reason}`) ? reason : 'unavailable';
    const memoryTypes = ['user', 'feedback', 'project', 'reference'];
    const validMemoryType = (type) => memoryTypes.includes(type);
    const validMemoryName = (name, type) => validMemoryType(type) && typeof name === 'string' && utf8Size(name) <= 128
      && name.startsWith(`${type}-`) && /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]*\.md(?![\s\S])/u.test(name.slice(type.length + 1));
    function memoryRow(value) {
      if (!validMemoryName(value?.name, value?.type) || typeof value.title !== 'string' || typeof value.description !== 'string'
        || typeof value.revision !== 'string' || !value.revision || value.relativePath !== `memory/${value.name}`
        || (Object.hasOwn(value, 'enabled') && typeof value.enabled !== 'boolean')) return null;
      const { name, type, title, description, revision, relativePath } = value;
      return { name, type, title, description, revision, relativePath, enabled: value.enabled ?? true };
    }
    function memoryList(value) {
      if (!Array.isArray(value?.entries) || (value.indexStale !== undefined && typeof value.indexStale !== 'boolean')) return null;
      const entries = value.entries.map(memoryRow);
      if (entries.some((entry) => !entry) || new Set(entries.map(({ name }) => name)).size !== entries.length) return null;
      const indexError = typeof value.indexError === 'string' ? memoryError(value.indexError) : null;
      const indexUnmanaged = value.indexExists === true && value.indexManaged === false && !indexError;
      return { entries, indexError, indexUnmanaged,
        indexStale: value.indexStale === true && (value.indexExists !== false || entries.length > 0 || Boolean(indexError)) };
    }
    async function requestMemory(workspaceId, lifetime, { mutation } = {}) {
      const deadline = AbortSignal.timeout(TIMEOUT_MS);
      try {
        const query = mutation ? '' : `?${new URLSearchParams({ workspaceId })}`;
        const response = await fetch(`${MEMORY_API}${query}`, {
          method: mutation ? 'POST' : 'GET', signal: AbortSignal.any([lifetime, deadline]), cache: 'no-store', credentials: 'same-origin',
          ...(mutation ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, ...mutation }) } : {}),
        });
        const value = await response.json().catch(() => null);
        if (deadline.aborted) return { error: mutation ? 'commit-unknown' : 'timeout' };
        if (response.ok && !value?.error) {
          if (mutation) {
            const row = memoryRow(value?.entry);
            if (mutation.action === 'create' && row?.name === mutation.name && row.type === mutation.type
              || mutation.action === 'set-enabled' && row?.name === mutation.name && value.entry.enabled === mutation.enabled && value.indexUpdated === true
              || mutation.action === 'delete' && value?.deleted === true
              || mutation.action === 'rebuild' && value?.indexUpdated === true) return { done: true };
            return { error: 'commit-unknown' };
          }
          const list = memoryList(value);
          if (list) return { list };
        } else if (value?.error && typeof value.error === 'string') {
          return { error: memoryError(value.error), partial: mutation && value.partial === true };
        } else if (response.status === 401 || response.status === 403) return { error: 'access-denied' };
        else if (!mutation && response.status === 404) return { error: 'memory-unavailable' };
      } catch { /* The refresh after an unconfirmed mutation is authoritative. */ }
      return { error: mutation ? 'commit-unknown' : deadline.aborted ? 'timeout' : 'unavailable' };
    }
    const memoryNameFromTitle = (type, title) => {
      if (!validMemoryType(type)) return '';
      const stem = title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-').replace(/^[\p{M}-]+|-+$/gu, '');
      const prefix = `${type}-`;
      let slug = '';
      for (const char of stem) {
        if (utf8Size(`${prefix}${slug}${char}.md`) > 128) break;
        slug += char;
      }
      return slug ? `${prefix}${slug}.md` : '';
    };
    const singleMemoryLine = (text, max) => text.trim() && text.isWellFormed() && utf8Size(text.trim()) <= max
      && !/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(text);
    function memoryDraftIssue(draft) {
      if (!validMemoryType(draft.type)) return 'type';
      if (!singleMemoryLine(draft.title, 200) || !singleMemoryLine(draft.description, 500)) return 'metadata';
      if (!validMemoryName(draft.name, draft.type)) return 'name';
      if (!draft.text.trim() || !draft.text.isWellFormed() || draft.text.includes('\0')
        || utf8Size(draft.text) > MEMORY_TEXT_BYTES) return 'text';
      return null;
    }
    function memoryDraftChanged(draft) {
      if (!draft) return false;
      return Boolean(draft.name || draft.type || draft.title || draft.description || draft.text);
    }
    const memoryNameTaken = (list, draft) => Boolean(draft && list?.entries.some(({ name }) => name === draft.name));
    const memoryIndexBlocked = (list) => Boolean(list?.indexUnmanaged || list?.indexError);
    const memoryEntryDraft = () => ({ name: '', type: '', title: '', description: '', text: '', useGeneratedName: true });

    function createMemory() {
      const listeners = new Set();
      let current;
      let state = null;
      function publish(next) {
        state = next;
        for (const listener of listeners) listener();
      }
      const patch = (next) => publish({ ...state, ...next });
      const busy = () => !state || state.loading || state.mutating;
      async function refresh() {
        if (busy() || state.confirmation) return;
        const opening = current;
        patch({ loading: true, listError: null });
        const { list, error } = await requestMemory(opening.workspaceId, opening.controller.signal);
        if (current === opening) patch({ list: list ?? null, loading: false, listError: error ?? null });
      }
      function close() {
        if (!current) return;
        current.controller.abort();
        current = undefined;
        publish(null);
      }
      function listed(target) {
        return !busy() && state.list?.entries.find(({ name, revision }) => target?.name === name && target.revision === revision);
      }
      async function mutate(mutation) {
        const opening = current;
        patch({ mutating: true, error: null, partial: false, confirmation: null, feedback: null });
        const result = await requestMemory(opening.workspaceId, opening.controller.signal, { mutation });
        if (opening !== current) return;
        const { list, error: listError } = await requestMemory(opening.workspaceId, opening.controller.signal);
        if (opening !== current) return;
        const settled = result.done || result.partial;
        const savedEntry = mutation.action === 'create';
        patch({ mutating: false, list: list ?? null, listError: listError ?? null,
          draft: settled && savedEntry ? null : state.draft,
          error: result.partial ? null : result.error ?? null, partial: result.partial === true,
          feedback: result.done ? savedEntry ? 'saved' : mutation.action === 'delete' ? 'deleted' : mutation.action === 'set-enabled' ? 'entryToggled' : 'rebuilt' : null });
      }
      return {
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
        getSnapshot: () => state,
        isMutating: () => state?.mutating === true,
        hasDraft: () => memoryDraftChanged(state?.draft),
        close, refresh,
        ensureOpen(workspaceId) {
          if (current?.workspaceId === workspaceId) return;
          close();
          current = { workspaceId, controller: new AbortController() };
          publish({ list: null, loading: false, mutating: false, draft: null, confirmation: null });
          void refresh();
        },
        add() {
          if (!busy() && state.list && !memoryIndexBlocked(state.list) && !state.draft && !state.confirmation) {
            patch({ draft: memoryEntryDraft(), error: null, partial: false, feedback: null });
          }
        },
        edit(field, value) {
          if (busy() || !state.draft || !['name', 'type', 'title', 'description', 'text'].includes(field)) return;
          if (field === 'type' && value !== '' && !validMemoryType(value)) return;
          const draft = { ...state.draft, [field]: value };
          if (field === 'name') draft.useGeneratedName = !value;
          if ((field === 'title' || field === 'type') && draft.useGeneratedName) draft.name = memoryNameFromTitle(draft.type, draft.title);
          else if (field === 'type' && validMemoryType(value) && validMemoryName(draft.name, state.draft.type)) {
            draft.name = `${value}-${draft.name.slice(state.draft.type.length + 1)}`;
          }
          patch({ draft, error: null, feedback: null });
        },
        cancelDraft() {
          if (!busy() && state.draft) patch({ draft: null, error: null, feedback: null });
        },
        save() {
          const draft = state?.draft;
          if (busy() || !draft || !state.list || memoryIndexBlocked(state.list)
            || memoryNameTaken(state.list, draft) || !memoryDraftChanged(draft) || memoryDraftIssue(draft)) return;
          const { name, type, title, description, text } = draft;
          return mutate({ action: 'create', name, type, title: title.trim(), description: description.trim(), text });
        },
        setEnabled(target, enabled) {
          const row = listed(target);
          if (row && typeof enabled === 'boolean' && row.enabled !== enabled && !memoryIndexBlocked(state.list) && !state.draft && !state.confirmation) {
            return mutate({ action: 'set-enabled', name: row.name, enabled, revision: row.revision });
          }
        },
        askDelete(target) {
          const row = listed(target);
          if (row && !memoryIndexBlocked(state.list) && !state.draft && !state.confirmation) {
            patch({ confirmation: row, error: null, partial: false, feedback: null });
          }
        },
        cancelDelete() {
          if (state?.confirmation) patch({ confirmation: null });
        },
        remove() {
          const row = listed(state?.confirmation);
          if (row && !memoryIndexBlocked(state.list)) return mutate({ action: 'delete', name: row.name, revision: row.revision });
        },
        rebuild() {
          if (!busy() && state.list && !state.confirmation) return mutate({ action: 'rebuild' });
        },
      };
    }

    function wireText(text, original) {
      if (blank(text)) return '';
      if (text === textareaText(original)) return original;
      // Textareas expose LF. Keep the existing line-ending style when it is consistent.
      if (/\r\n/.test(original) && !/(^|[^\r])\n|\r(?!\n)/.test(original)) return text.replace(/\n/g, '\r\n');
      if (original.includes('\r') && !original.includes('\n')) return text.replace(/\n/g, '\r');
      return text;
    }

    function canSave(state) {
      return Boolean(state?.base && !state.pending && !state.review
        && (blank(state.draft) || state.draft !== textareaText(state.base.text)));
    }

    async function requestPreferences(workspaceId, lifetime, update, baseline) {
      const reading = update === undefined;
      try {
        const signal = AbortSignal.any([lifetime, AbortSignal.timeout(TIMEOUT_MS)]);
        const response = await fetch(reading ? `${PREFERENCES_API}?${new URLSearchParams({ workspaceId })}` : PREFERENCES_API, {
          method: reading ? 'GET' : 'PUT', signal, cache: 'no-store', credentials: 'same-origin',
          ...(reading ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, ...update }) }),
        });
        const value = await response.json().catch(() => null);
        if (response.ok && value) {
          const { memoryEnabled, memoryInstruction = null, permissionPreset, revision,
            memoryAvailable = reading ? true : baseline?.memoryAvailable,
            memoryDefaultInstruction = reading ? null : baseline?.memoryDefaultInstruction } = value;
          if (typeof memoryEnabled === 'boolean' && typeof memoryAvailable === 'boolean'
            && (memoryInstruction === null || typeof memoryInstruction === 'string')
            && (memoryDefaultInstruction === null || typeof memoryDefaultInstruction === 'string')
            && (permissionPreset === null || PERMISSION_PRESETS.includes(permissionPreset))
            && Number.isSafeInteger(revision) && revision >= 0) {
            return { preferences: { memoryEnabled, memoryInstruction, memoryAvailable, memoryDefaultInstruction, permissionPreset, revision } };
          }
        } else {
          if (value?.error === 'memory-unavailable') return { error: 'memory.component' };
          if (value?.error === 'preferences-conflict') return { error: 'prefsConflict' };
          if (!reading && update.memoryEnabled && baseline?.memoryEnabled === false && Object.hasOwn(en, `memory.error.${value?.error}`)) return { error: `memory.error.${value.error}` };
          if (response.status === 409) return { error: 'prefsConflict' };
        }
      } catch { /* Retry a read to reconcile an unconfirmed save before writing again. */ }
      return { error: 'prefsFailed' };
    }

    const memoryChoice = (state) => state.preferencesDraft?.memoryEnabled ?? state.preferences?.memoryEnabled;
    const memoryChoiceChanged = (state) => Object.hasOwn(state.preferencesDraft ?? {}, 'memoryEnabled')
      && memoryChoice(state) !== state.preferences?.memoryEnabled;
    const memoryInstructionChanged = (state) => Object.hasOwn(state.preferencesDraft ?? {}, 'memoryInstruction')
      && state.preferencesDraft.memoryInstruction !== state.preferences?.memoryInstruction;
    const memorySettingsChanged = (state) => memoryChoiceChanged(state) || memoryInstructionChanged(state);
    const permissionChanged = (state) => Object.hasOwn(state.preferencesDraft ?? {}, 'permissionPreset')
      && state.preferencesDraft.permissionPreset !== state.preferences?.permissionPreset;
    const changedPreferences = (state) => permissionChanged(state) || memorySettingsChanged(state);
    const utf8Size = (text) => new TextEncoder().encode(text).byteLength;
    function memoryInstructionIssue(value) {
      if (value == null) return null;
      if (!value.isWellFormed() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) return 'memory.instructionEncoding';
      if (!value.trim()) return 'memory.instructionEmpty';
      return utf8Size(value) > MEMORY_INSTRUCTION_BYTES ? 'memory.instructionTooLong' : null;
    }

    function createEditor(notify, skills, hooks, memory, tools) {
      const listeners = new Set();
      let state = null;
      let active;
      let preferencesLifetime;
      let memoryVisited = false;
      let mounted = false;
      let disposed = false;
      function publish(next) {
        state = next;
        for (const listener of listeners) listener();
      }
      const patch = (fields) => publish({ ...state, ...fields });
      function close() {
        active?.abort();
        active = undefined;
        preferencesLifetime?.abort();
        preferencesLifetime = undefined;
        memoryVisited = false;
        if (state) publish(null);
        skills.close();
        hooks.close();
        memory.close();
        tools.close();
      }
      function begin(pending, fields) {
        const controller = new AbortController();
        active = controller;
        patch({ ...fields, pending });
        return controller.signal;
      }
      function finish(fields) {
        active = undefined;
        patch({ ...fields, pending: null });
      }
      async function load() {
        if (!state || active || state.base) return;
        const { workspaceId } = state;
        const signal = begin('loading', { error: null });
        const { file, error } = await request(workspaceId, signal);
        if (signal.aborted) return;
        finish(file ? { base: file, draft: textareaText(file.text) } : { error });
      }
      async function loadPreferences(preserveError = false) {
        const signal = preferencesLifetime?.signal;
        if (!state || !signal || state.preferencesBusy) return;
        patch({ preferencesBusy: true, ...(preserveError ? {} : { preferencesError: null }) });
        const { preferences, error } = await requestPreferences(state.workspaceId, signal);
        if (signal.aborted) return;
        const previousInstruction = state.preferencesBeforeConflict?.memoryInstruction;
        const compareInstruction = preferences && state.preferencesBeforeConflict && memoryInstructionChanged({ ...state, preferences })
          && previousInstruction !== preferences.memoryInstruction;
        patch({ preferencesBusy: false, preferences: preferences ?? null,
          preferencesError: preserveError ? state.preferencesError : error,
          ...(preferences ? { preferencesBeforeConflict: null, compareMemoryInstruction: Boolean(compareInstruction) } : {}) });
        if (preferences?.memoryAvailable && memoryVisited) memory.ensureOpen(state.workspaceId);
        if (preferences?.memoryAvailable === false) memory.close();
      }
      async function readLatest(workspaceId, signal, review) {
        const { file, error } = await request(workspaceId, signal);
        if (signal.aborted) return;
        const submitted = review.submitted;
        const matched = review.reason === 'result-unknown' && file?.path === state.base.path
          && (submitted === '' ? !file.exists : file.exists && file.text === submitted);
        // A later Check can confirm an earlier save while the user has since changed the draft.
        if (matched) finish({ base: file, review: null, feedback: 'matched' });
        else finish({ review: { ...review, file, error } });
      }
      return {
        attach() {
          mounted = true;
          return () => { mounted = false; close(); };
        },
        dispose() { disposed = true; close(); },
        getSnapshot: () => state,
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
        open(workspaceId, displayTitle, opener) {
          if (disposed || !mounted || state) return;
          preferencesLifetime = new AbortController();
          publish({ workspaceId, displayTitle, opener, base: null, draft: '', pending: 'loading', error: null, review: null });
          void load();
          void loadPreferences();
        },
        cancel() { if (state?.pending !== 'saving' && !skills.isMutating() && !hooks.isMutating() && !memory.isMutating()) close(); },
        retry: load,
        retryPreferences: loadPreferences,
        visitMemory() {
          if (!state) return;
          memoryVisited = true;
          if (state.preferences?.memoryAvailable) memory.ensureOpen(state.workspaceId);
        },
        editPreference(field, value) {
          if (!state?.preferences || state.preferencesBusy || !['permissionPreset', 'memoryEnabled', 'memoryInstruction'].includes(field)) return;
          if (field !== 'permissionPreset' && !state.preferences.memoryAvailable) return;
          const preferencesDraft = { ...state.preferencesDraft };
          const baseline = state.preferences[field];
          if (baseline === value) delete preferencesDraft[field];
          else preferencesDraft[field] = value;
          patch({ preferencesDraft, preferencesError: null });
        },
        async savePreferences() {
          if (!preferencesLifetime || !state?.preferences || state.preferencesBusy || !changedPreferences(state)) return false;
          const signal = preferencesLifetime.signal;
          const previous = state.preferences;
          if (memorySettingsChanged(state) && !previous.memoryAvailable) return false;
          const { memoryInstruction = previous.memoryInstruction, permissionPreset = previous.permissionPreset } = state.preferencesDraft ?? {};
          if (memoryInstructionChanged(state) && memoryInstructionIssue(memoryInstruction)) return false;
          const data = { memoryEnabled: memoryChoice(state), memoryInstruction, permissionPreset, revision: previous.revision };
          patch({ preferencesBusy: true, preferencesError: null });
          const { preferences, error } = await requestPreferences(state.workspaceId, signal, data, previous);
          if (signal.aborted) return false;
          if (preferences) {
            patch({ preferences, preferencesBusy: false, preferencesDraft: null, compareMemoryInstruction: false });
            return true;
          }
          patch({ preferences: null, preferencesBusy: false, preferencesError: error,
            ...(error === 'prefsConflict' ? { preferencesBeforeConflict: previous } : {}) });
          await loadPreferences(true);
          if (signal.aborted) return false;
          // If the server committed our write despite losing the response, continue with the other settings.
          if (state.preferences && !changedPreferences(state)) {
            patch({ preferencesDraft: null, preferencesError: null });
            return true;
          }
          return false;
        },
        edit(draft) {
          if (!state?.base || active) return;
          patch({ draft, error: null, feedback: null });
        },
        check() {
          if (!state?.review || active) return;
          const review = { ...state.review, file: undefined, error: undefined };
          const { workspaceId } = state;
          const signal = begin('checking', { review });
          return readLatest(workspaceId, signal, review);
        },
        accept() {
          const latest = state?.review?.file;
          if (active || !latest || latest.path !== state.base.path) return;
          patch({ base: latest, review: null });
        },
        async save({ keepOpen = false } = {}) {
          if (active || skills.isMutating() || hooks.isMutating() || !canSave(state)) return;
          const { workspaceId, draft, base } = state;
          const text = wireText(draft, base.text);
          if (!text.isWellFormed()) { patch({ error: 'invalid-encoding' }); return; }
          if (new TextEncoder().encode(text).byteLength > MAX_TEXT_BYTES) {
            patch({ error: 'file-too-large' });
            return;
          }
          const signal = begin('saving', { error: null, feedback: null });
          const { file, error } = await request(workspaceId, signal, { text, revision: base.revision });
          if (signal.aborted) return;
          if (file) {
            if (keepOpen) finish({ base: file, draft: textareaText(file.text), review: null });
            else close();
            notify('saved');
            return true;
          }
          if (['invalid-request', 'file-too-large'].includes(error)) { finish({ error }); return; }
          const review = { reason: error, submitted: text };
          if (['instructions-conflict', 'result-unknown', 'directory-changed'].includes(error)) {
            patch({ review, pending: 'checking' });
            await readLatest(workspaceId, signal, review);
          } else finish({ review });
        },
      };
    }

    // Match the geometry and theme of the global Settings panel without importing private Client modules.
    const styles = `
      .dsh-wpi-dialog { position: absolute; inset: 0; box-sizing: border-box; inline-size: min(800px, calc(100vw - 48px));
        block-size: min(800px, calc(100dvh - 2 * max(24px, var(--dsh-frame-overlay-top, 24px))));
        max-block-size: none; max-inline-size: none; margin: auto; padding: 0; overflow: hidden; border: 0;
        border-radius: var(--dsw-radius-panel, 28px); background: var(--dsw-alias-bg-layer-2);
        box-shadow: var(--dsw-elevation-prominent); color: var(--dsw-alias-label-primary);
        font: 400 14px/22px var(--dsw-font-family, system-ui, sans-serif); pointer-events: auto;
        --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
        --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2); }
      .dsh-wpi-dialog { display: grid; grid-template: 'header header' auto 'nav options' minmax(0, 1fr) 'footer footer' auto / 188px minmax(0, 1fr); }
      /* Native fullscreen Files and the narrow workspace drawer own the foreground. */
      [data-rightbar-fullscreen] > [data-shell-overlay] .dsh-wpi-dialog,
      [data-sidebar-drawer]:not([data-sidebar-collapsed]) > [data-shell-overlay] .dsh-wpi-dialog { visibility: hidden; }
      .dsh-wpi-dialog[data-compact] {
        grid-template: 'header' auto 'nav' auto 'options' minmax(0, 1fr) 'footer' auto / minmax(0, 1fr);
      }
      .dsh-wpi-dialog[data-compact] .wpi-tabs { flex-direction: row; overflow-x: auto; }
      @media (min-width: 768px) {
        :not([data-rightbar-collapsed]):not([data-rightbar-fullscreen]) > [data-shell-overlay] .dsh-wpi-dialog {
          left: 24px; right: auto; inline-size: min(800px, max(352px, calc(30vw - 48px)));
        }
      }
      .dsh-wpi-dialog :is(h2,h3,p) { margin: 0; overflow-wrap: anywhere; }
      .dsh-wpi-dialog .wpi-header { grid-area: header; display: flex; align-items: center;
        gap: 12px; min-inline-size: 0; padding: 20px 14px 6px 24px; }
      .dsh-wpi-dialog .wpi-heading { flex: none; font-size: 16px; line-height: 24px; font-weight: 500; }
      .dsh-wpi-dialog .wpi-workspace { margin-inline-start: auto; min-inline-size: 0; overflow: hidden;
        text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); }
      .dsh-wpi-dialog .wpi-close { flex: none; display: inline-flex; align-items: center; justify-content: center;
        inline-size: 28px; block-size: 28px; border: 0; border-radius: var(--dsw-radius-sm, 8px); padding: 0;
        background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; }
      .dsh-wpi-dialog .wpi-close:disabled { opacity: .4; cursor: default; }
      .dsh-wpi-dialog .wpi-skill-tree { min-inline-size: 0; }
      .dsh-wpi-dialog .wpi-tree-divider { border: 0; border-block-start: 1px solid var(--dsw-alias-border-l2); margin: 8px 0; }
       .dsh-wpi-dialog .wpi-filter-tabs { display: flex; flex-wrap: wrap; gap: 4px; min-inline-size: 0; }
       .dsh-wpi-dialog .wpi-filter-tabs[data-scrollable] { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-inline: contain; padding: 2px; }
       .dsh-wpi-dialog .wpi-filter-tabs[data-scrollable] .wpi-tab { white-space: nowrap; }
       .dsh-wpi-dialog .wpi-memory-inactive { opacity: .58; }
       .dsh-wpi-dialog .wpi-memory-paused .wpi-card-copy { opacity: .65; }
       .dsh-wpi-dialog .wpi-tabs { grid-area: nav; display: flex; flex-direction: column; gap: 4px; min-inline-size: 0;
        overflow: auto; overscroll-behavior: contain; padding: 10px 12px 12px; }
      .dsh-wpi-dialog .wpi-tab { flex: none; display: flex; align-items: center; gap: 8px; min-block-size: 40px;
        min-inline-size: 0; padding: 9px 16px 9px 12px; border: 0; border-radius: var(--dsw-radius-md, 12px);
        background: transparent; color: inherit; text-align: start; font: inherit; cursor: pointer; }
      .dsh-wpi-dialog .wpi-tab > svg { flex: none; }
      .dsh-wpi-dialog .wpi-tab:disabled { cursor: default; opacity: .6; }
      .dsh-wpi-dialog .wpi-unsaved { flex: none; inline-size: 7px; block-size: 7px; border-radius: 50%;
        background: var(--dsw-alias-state-warn-primary); }
      .dsh-wpi-dialog .wpi-tab[aria-selected='true'] {
        background: var(--dsw-specific-sidebar-nav-item-active, var(--dsw-alias-bg-module-platform)); }
      @media (hover: hover) {
        .dsh-wpi-dialog .wpi-tab:not([aria-selected='true']):not(:disabled):hover {
          background: var(--dsw-alias-interactive-bg-hover); }
      }
      .dsh-wpi-dialog .wpi-panel { grid-area: options; min-block-size: 0; min-inline-size: 0; overflow: auto;
        overscroll-behavior: contain; padding: 10px 24px 24px; scroll-padding-block: 10px; }
      .dsh-wpi-dialog .wpi-panel[hidden] { display: none; }
      .dsh-wpi-dialog .wpi-panel:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid
        var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }
      .dsh-wpi-dialog .wpi-grid { display: grid; align-content: start; gap: 10px; min-inline-size: 0; }
      .dsh-wpi-dialog .wpi-fields { display: grid; gap: 12px; }
      .dsh-wpi-dialog .wpi-name-input { min-inline-size: 0; min-block-size: 36px;
        padding: 4px 12px; border: .5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md, 12px);
        background: transparent; color: inherit; font: inherit; }
      .dsh-wpi-dialog .wpi-preferences { display: grid; container: wpi-preferences / inline-size; }
      .dsh-wpi-dialog .wpi-memory .wpi-skill-toggle { padding-block: 4px; }

      .dsh-wpi-dialog .wpi-memory-type-control { justify-self: start; }
      .dsh-wpi-dialog .wpi-mode-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, auto);
        align-items: center; gap: 8px 20px; padding-block: 16px;
        border-block-start: .5px solid var(--dsw-alias-border-l2); }
      .dsh-wpi-dialog .wpi-mode-copy { display: grid; gap: 4px; min-inline-size: 0; overflow-wrap: anywhere; }
      .dsh-wpi-dialog .wpi-mode-copy > label { font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); }
      .dsh-wpi-dialog .wpi-mode-copy > .wpi-note { color: var(--dsw-alias-label-tertiary); }
      .dsh-wpi-dialog .wpi-mode-control { position: relative; display: inline-flex; min-inline-size: 0;
        max-inline-size: 100%; justify-self: end; }
      .dsh-wpi-dialog .wpi-mode-select { appearance: none; field-sizing: content; min-inline-size: 0;
        max-inline-size: 100%; min-block-size: 36px;
        padding-block: 0; padding-inline: 14px 42px; border: 0; border-radius: var(--dsw-radius-md);
        background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary);
        font: inherit; font-size: 14px; line-height: 22px; text-overflow: ellipsis; cursor: pointer; }
      .dsh-wpi-dialog .wpi-mode-control > svg { position: absolute; inset-inline-end: 14px;
        inset-block-start: calc(50% - 8px); pointer-events: none; }
      .dsh-wpi-dialog .wpi-mode-control:has(:disabled) { opacity: .6; }
      .dsh-wpi-dialog .wpi-mode-select:disabled { cursor: default; }
      .dsh-wpi-dialog .wpi-mode-select:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid
        var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
      @media (hover: hover) {
        .dsh-wpi-dialog .wpi-mode-select:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
      }
      @media (forced-colors: active) {
        .dsh-wpi-dialog .wpi-mode-select { appearance: auto; padding-inline-end: 14px; border: 1px solid ButtonText; }
        .dsh-wpi-dialog .wpi-mode-control > svg { display: none; }
      }
      @container wpi-preferences (max-width: 22rem) {
        .dsh-wpi-dialog .wpi-mode-row { grid-template-columns: minmax(0, 1fr); }
      }
       .dsh-wpi-dialog .wpi-source-section { padding-block-start: 16px; border-block-start: .5px solid var(--dsw-alias-border-l2); }
      .dsh-wpi-dialog .wpi-source-row { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 8px; align-items: center; }
      .dsh-wpi-dialog .wpi-source-actions { display: grid; grid-template-columns: repeat(3, 28px); column-gap: 4px; }
      .dsh-wpi-dialog .wpi-source-actions > button { grid-row: 1; }
      .dsh-wpi-dialog .wpi-source-actions > [data-action='open'] { grid-column: 1; }
      .dsh-wpi-dialog .wpi-source-actions > [data-action='download'] { grid-column: 2; }
      .dsh-wpi-dialog .wpi-source-actions > [data-action='delete'] { grid-column: 3; }
      .dsh-wpi-dialog .wpi-source-name { position: relative; display: flex; min-inline-size: 0; white-space: nowrap; }
      .dsh-wpi-dialog .wpi-source-name-start { min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; }
      .dsh-wpi-dialog .wpi-source-name-end { flex: 0 0 auto; max-inline-size: 60%; overflow: hidden; text-overflow: ellipsis; }
      .dsh-wpi-dialog .wpi-hook-section { min-inline-size: 0; }
      .dsh-wpi-dialog .wpi-hook-section [data-hook-name]:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid
        var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }
      .dsh-wpi-dialog .wpi-hook-section [aria-disabled='true'] { opacity: .4; cursor: default; }
      .dsh-wpi-dialog .wpi-hook-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .dsh-wpi-dialog .wpi-hook-title { flex: 1 1 120px; }
       .dsh-wpi-dialog :is(.wpi-hook-title, .wpi-memory-title) { display: flex; min-inline-size: 0; gap: 6px; }
      .dsh-wpi-dialog .wpi-hook-controls { display: flex; align-items: center; justify-content: flex-end;
        gap: 4px; margin-inline-start: auto; max-inline-size: 100%; }
      .dsh-wpi-dialog .wpi-hook-controls .wpi-mode-control { flex: 0 1 auto; }
      .dsh-wpi-dialog .wpi-hook-controls .wpi-mode-select { inline-size: 100%; }
      .dsh-wpi-dialog .wpi-hook-controls > button { flex: none; }
      .dsh-wpi-dialog .wpi-hook-preview-fields { border-block-start: .5px solid var(--dsw-alias-border-l2); padding-block-start: 10px; }
      .dsh-wpi-dialog .wpi-hook-preview-controls { display: flex; flex-wrap: wrap; gap: 8px; }
      .dsh-wpi-dialog .wpi-hook-preview-controls:empty { display: none; }
      .dsh-wpi-dialog .wpi-hook-preview-controls .wpi-field { flex: 1 1 145px; }
      .dsh-wpi-dialog .wpi-hook-preview-controls .wpi-mode-select { inline-size: 100%; appearance: auto; padding-inline: 8px; }
      .dsh-wpi-dialog .wpi-hook-preview-input { min-inline-size: 0; min-block-size: 36px; border: .5px solid var(--dsw-alias-border-l2);
        border-radius: var(--dsw-radius-md); padding-inline: 8px; background: var(--dsw-alias-bg-module-platform); color: inherit; font: inherit; }
      .dsh-wpi-dialog .wpi-hook-preview-fields ul { margin-block: 4px 0; padding-inline-start: 18px; }
      .dsh-wpi-dialog .wpi-hook-feedback:empty { position: absolute; }
      .dsh-wpi-dialog .wpi-hook-status[data-state='needs-confirmation'] { color: var(--dsw-alias-state-warn-primary); }
      .dsh-wpi-dialog .wpi-field { display: grid; align-content: start; min-inline-size: 0; gap: 6px; }
      @media (min-width: 768px) { .dsh-wpi-dialog .wpi-compare { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      .dsh-wpi-dialog .wpi-note, .dsh-wpi-dialog .wpi-error, .dsh-wpi-dialog .wpi-notice { font-size: 12px; line-height: 18px; }
      .dsh-wpi-dialog .wpi-note { color: var(--dsw-alias-label-secondary); }
      .dsh-wpi-dialog .wpi-error { color: var(--dsw-alias-state-error-primary); }
      .dsh-wpi-dialog .wpi-notice { color: var(--dsw-alias-label-secondary); padding: 8px 10px;
        border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-alias-bg-module-platform); }
      .dsh-wpi-dialog .wpi-warning { color: var(--dsw-alias-label-primary); border-inline-start: 2px solid var(--dsw-alias-state-warn-primary); }
      .dsh-wpi-dialog .wpi-input { box-sizing: border-box; inline-size: 100%;
        block-size: clamp(64px, 24dvh, 214px); min-block-size: 64px; resize: vertical;
        padding: 9px 14px; border: .5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-lg, 16px);
        background: transparent; color: inherit; font: 400 13px/20px var(--dsw-font-family-code, ui-monospace, monospace); }
      .dsh-wpi-dialog .wpi-latest-title { font-size: 14px; line-height: 22px; font-weight: 500; }
      .dsh-wpi-dialog .wpi-button { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;
        gap: 4px; min-block-size: 36px; max-inline-size: 100%; text-align: center; overflow-wrap: anywhere;
        padding: 0 14px; border: .5px solid transparent; border-radius: var(--dsw-radius-md, 12px);
        box-shadow: inset 0 0 0 var(--dsh-hairline-width, .5px) var(--dsw-alias-border-l3);
        background: transparent; color: inherit; font: inherit; cursor: pointer; }
      .dsh-wpi-dialog .wpi-small { min-block-size: 28px; padding: 0 10px; border-radius: var(--dsw-radius-sm, 8px);
        font-size: 12px; line-height: 18px; }
      .dsh-wpi-dialog .wpi-primary { box-shadow: none; background: var(--dsw-alias-button-primary-fill);
        color: var(--dsw-alias-label-primary-foreground); }
      @media (hover: hover) {
        .dsh-wpi-dialog :is(.wpi-button,.wpi-close):hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
        .dsh-wpi-dialog .wpi-button.wpi-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
      }
      .dsh-wpi-dialog .wpi-button:disabled { opacity: .4; cursor: not-allowed; }
      .dsh-wpi-dialog :is(button,input,select,textarea):focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid
        var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
      .dsh-wpi-dialog .wpi-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .dsh-wpi-dialog .wpi-footer { grid-area: footer; justify-content: flex-end;
        padding: 12px 24px; border-block-start: .5px solid var(--dsw-alias-border-l2); }
      .dsh-wpi-dialog .wpi-save-status { margin-inline-end: auto; }
      .dsh-wpi-dialog .wpi-skills { gap: 8px; }
      .dsh-wpi-dialog .wpi-skills-heading { justify-content: space-between; }
      .dsh-wpi-dialog .wpi-section-heading { font-size: 16px; line-height: 24px; font-weight: 500; }
      .dsh-wpi-dialog .wpi-card-summary.wpi-card-readonly { cursor: default; }
      .dsh-wpi-dialog .wpi-skill-list { list-style: none; margin: 0; padding: 0; gap: 8px; }
      .dsh-wpi-dialog .wpi-skill-card { gap: 4px; padding: 10px 12px;
        border: .5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-lg, 16px);
        background: var(--dsw-alias-card-fill, var(--dsw-alias-bg-layer-2)); }
      .dsh-wpi-dialog .wpi-skill-card-readonly { background: transparent; }
       .dsh-wpi-dialog .wpi-tool-parameters { margin: 0; overflow-wrap: anywhere; }
       .dsh-wpi-dialog .wpi-tool-parameters dd { margin-inline-start: 1em; }
       .dsh-wpi-dialog .wpi-skill-name { font-size: 14px; line-height: 20px; font-weight: 500; overflow-wrap: anywhere; }
      .dsh-wpi-dialog .wpi-card-readonly .wpi-skill-name { color: var(--dsw-alias-label-secondary); }
      .dsh-wpi-dialog .wpi-skill-description { font-size: 13px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
      .dsh-wpi-dialog .wpi-card-head { display: flex; align-items: flex-start; gap: 8px; }
      .dsh-wpi-dialog .wpi-card-summary { display: flex; align-items: flex-start; gap: 8px; min-inline-size: 0; flex: 1;
        padding: 2px 4px; border: 0; background: transparent; color: inherit; text-align: start; font: inherit; cursor: pointer; }
      .dsh-wpi-dialog .wpi-card-summary { border-radius: var(--dsw-radius-sm, 8px); }
      @media (hover: hover) {
        .dsh-wpi-dialog .wpi-skill-card:not(.wpi-skill-card-readonly):hover { background: var(--dsw-alias-interactive-bg-hover); }
      }
      .dsh-wpi-dialog .wpi-skill-state { flex: 0 0 16px; display: grid; place-items: center; block-size: 20px; }
      .dsh-wpi-dialog .wpi-skill-state::before { content: ''; inline-size: 8px; block-size: 8px;
        border-radius: 50%; corner-shape: round; background: currentColor;
        box-shadow: 0 0 0 .5px color-mix(in srgb, currentColor 50%, var(--dsw-alias-label-primary)); }
      .dsh-wpi-dialog .wpi-skill-state:is([data-state='both'],[data-state='enabled']) { color: var(--dsw-alias-state-success-primary); }
      .dsh-wpi-dialog .wpi-skill-state:is([data-state='model'],[data-state='command']) { color: var(--dsw-alias-state-warn-primary); }
      .dsh-wpi-dialog .wpi-skill-state:is([data-state='neither'],[data-state='disabled']) { color: var(--dsw-alias-state-error-primary); }
      .dsh-wpi-dialog .wpi-visually-hidden { position: absolute; inline-size: 1px; block-size: 1px;
        padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      .dsh-wpi-dialog .wpi-card-copy { display: grid; min-inline-size: 0; gap: 4px; }
      .dsh-wpi-dialog .wpi-card-copy > span { overflow-wrap: anywhere; }
      .dsh-wpi-dialog .wpi-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--dsw-alias-label-secondary); }
      .dsh-wpi-dialog .wpi-icon-button { flex: none; inline-size: 28px; min-block-size: 28px; padding: 0;
        border: 0; border-radius: var(--dsw-radius-sm, 8px); box-shadow: none; color: var(--dsw-alias-label-secondary); }
      .dsh-wpi-dialog .wpi-icon-button > svg { flex: none; }
      .dsh-wpi-dialog .wpi-skill-actions { display: flex; justify-content: flex-end; }
      .dsh-wpi-dialog .wpi-danger { color: var(--dsw-alias-state-error-primary); }
      .dsh-wpi-dialog .wpi-card-controls { padding: 4px; }
      .dsh-wpi-dialog .wpi-card-controls[hidden] { display: none; }
      .dsh-wpi-dialog .wpi-delete-confirm { margin-block-start: 8px; }
      .dsh-wpi-dialog .wpi-skill-settings { display: grid; margin-block: 4px;
        border-block: .5px solid var(--dsw-alias-border-l2); }
      .dsh-wpi-dialog .wpi-skill-toggle { display: flex; align-items: center; justify-content: space-between;
        gap: 12px; padding-block: 6px; font-size: 14px; line-height: 20px; }
      .dsh-wpi-dialog .wpi-skill-toggle > span { min-inline-size: 0; overflow-wrap: anywhere; }
      .dsh-wpi-dialog .wpi-skill-toggle + .wpi-skill-toggle { border-block-start: .5px solid var(--dsw-alias-border-l2); }
      .dsh-wpi-dialog .wpi-switch { box-sizing: border-box; position: relative; flex: none;
        inline-size: 36px; block-size: 20px; padding: 2px; border: 0; border-radius: 999px; corner-shape: round;
        background: var(--dsw-alias-border-l3); cursor: pointer; }
      .dsh-wpi-dialog .wpi-switch-thumb { display: block; inline-size: 16px; block-size: 16px;
        border-radius: 50%; corner-shape: round; background: var(--dsw-alias-switch-thumb); transition: transform .12s ease; }
      .dsh-wpi-dialog .wpi-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
      .dsh-wpi-dialog .wpi-switch[aria-checked='true'] .wpi-switch-thumb {
        background: var(--dsw-alias-label-primary-foreground); transform: translateX(16px); }
      .dsh-wpi-dialog .wpi-switch[aria-checked='true']:dir(rtl) .wpi-switch-thumb { transform: translateX(-16px); }
      .dsh-wpi-dialog .wpi-switch:disabled { opacity: .5; cursor: default; }
      .dsh-wpi-dialog .wpi-skills-progress { display: block; inline-size: 100%; block-size: 6px;
        accent-color: var(--dsw-alias-state-business-primary); }
      .dsh-wpi-dialog .wpi-replace { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      @media (prefers-reduced-motion: reduce) { .dsh-wpi-dialog .wpi-switch-thumb { transition: none; } }
      @media (pointer: coarse) { .dsh-wpi-dialog .wpi-input { font-size: 16px; } }
      @media ${NARROW_SETTINGS} {
        .dsh-wpi-dialog { inline-size: calc(100vw - 24px);
          block-size: min(800px, calc(100dvh - 2 * max(12px, var(--dsh-frame-overlay-top, 12px)))); }
        .dsh-wpi-dialog { grid-template: 'header' auto 'nav' auto 'options' minmax(0, 1fr) 'footer' auto / minmax(0, 1fr); }
        .dsh-wpi-dialog .wpi-header { gap: 6px 12px; padding: 12px 12px 4px 16px; }

       .dsh-wpi-dialog .wpi-tabs { flex-direction: row; padding: 8px 16px 10px; }
        .dsh-wpi-dialog .wpi-tab { flex: 1 0 auto; justify-content: center; padding-inline: 12px; }
        .dsh-wpi-dialog .wpi-panel { padding-inline: 16px; padding-block-end: 16px; }
      }
      @media (max-width: 480px) {
        .dsh-wpi-dialog .wpi-header { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
        .dsh-wpi-dialog .wpi-workspace { margin-inline-start: 0; grid-row: 2; grid-column: 1 / -1; }
        .dsh-wpi-dialog .wpi-close { grid-row: 1; grid-column: 2; }
      }
    `;

    function Button({ primary, small, danger, type = 'button', buttonRef, ...props }) {
      const className = `wpi-button${primary ? ' wpi-primary' : ''}${small ? ' wpi-small' : ''}${danger ? ' wpi-danger' : ''}`;
      return h('button', { type, ref: buttonRef, className, ...props });
    }

    // Reuse DSH's mounted SVG symbols without importing its private component package.
    function StockIcon({ name }) {
      const symbol = `dsw-icon-${name}`;
      return h('svg', { width: 16, height: 16, 'data-icon': symbol, 'aria-hidden': true, focusable: 'false' },
        h('use', { href: `#${symbol}` }));
    }

    function SettingsIcon() { return h(StockIcon, { name: SETTINGS_TABS[0].icon }); }

    function TabIcon({ name }) {
      if (name !== 'mcp') return h(StockIcon, { name });
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
        h('path', { d: 'M6 2.5V6m4-3.5V6M4 6h8v1a4 4 0 0 1-8 0V6Zm4 5v2.5', fill: 'none',
          stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function SkillIconButton({ icon, label, name, buttonRef, disabled, onClick }) {
      return h('button', { type: 'button', ref: buttonRef, title: label, 'aria-label': `${label} — ${name}`,
        className: icon === 'trash' ? 'wpi-button wpi-icon-button wpi-danger' : 'wpi-button wpi-icon-button', disabled, onClick },
        h(StockIcon, { name: icon === 'trash' ? 'trash-outline-regular' : 'eye-outline-regular' }));
    }

    function skillInvocationStatus({ modelInvocable, userInvocable }) {
      if (!modelInvocable) return userInvocable ? 'command' : 'neither';
      return userInvocable ? 'both' : 'model';
    }

    function CloseButton({ label, disabled, onClick }) {
      return h('button', { type: 'button', className: 'wpi-close', 'aria-label': label, disabled, onClick },
        h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
          h('path', { d: 'M3.5 3.5l9 9m0-9l-9 9', fill: 'none', stroke: 'currentColor', strokeWidth: 1, strokeLinecap: 'round' })));
    }

    const renderSkillError = (reason, t) => t(`skills.error.${skillError(reason) ? reason : 'unavailable'}`);

    function SkillSwitch({ checked, label, name, describedBy, disabled, onChange }) {
      return h('div', { className: 'wpi-skill-toggle' },
        h('span', null, label),
        h('button', { type: 'button', role: 'switch', className: 'wpi-switch', 'aria-checked': checked, 'aria-describedby': describedBy,
          'aria-label': name ? `${label} — ${name}` : label, disabled, onClick: () => { if (!disabled) return onChange(!checked); } },
        h('span', { className: 'wpi-switch-thumb', 'aria-hidden': true })));
    }

    const skillTreeFallbacks = new Map();
    function skillTreeOptions(t) {
      const message = t('skills.treeUnavailable');
      if (!skillTreeFallbacks.has(message)) skillTreeFallbacks.set(message, { fallback: h('p', { className: 'wpi-note' }, message) });
      return skillTreeFallbacks.get(message);
    }
    const SKILL_TREE_ROOT = 'skill';
    function SkillTree({ skill, controller, complete, onFile, opening, t, renderFactorySlot }) {
      const [branches, setBranches] = useState(new Map());
      const [expanded, setExpanded] = useState([]);
      const requests = useRef(new Map());
      useLayoutEffect(() => {
        const pending = requests.current;
        return () => { for (const request of pending.values()) request.abort(); pending.clear(); };
      }, []);
      const entries = [{ path: SKILL_TREE_ROOT, name: skill.tree.label, meta: { kind: 'directory' } }];
      const directories = Object.create(null);
      for (const [path, branch] of branches) {
        if (branch.loading) directories[path] = { loading: true };
        else if (branch.error) directories[path] = { failure: renderSkillError(branch.error, t) };
        else {
          if (branch.truncated) directories[path] = { truncated: true };
          for (const { name, type } of branch.entries) entries.push({ path: `${path}/${name}`, name,
            meta: { kind: type, hidden: name.startsWith('.') } });
        }
      }
      const known = (entry, kind) => entries.some(row => row.path === entry.path && row.meta.kind === kind);
      async function onToggle(entry, next) {
        if (!known(entry, 'directory') || (next && !complete)) return;
        const { path } = entry;
        setExpanded(paths => next ? paths.includes(path) ? paths : [...paths, path] : paths.filter(value => value !== path));
        if (!next || requests.current.has(path) || (branches.has(path) && !branches.get(path).error)) return;
        const request = new AbortController();
        requests.current.set(path, request);
        setBranches(current => new Map(current).set(path, { loading: true }));
        try {
          const result = await controller.readTree(skill, path.slice(SKILL_TREE_ROOT.length + 1), request.signal);
          if (requests.current.get(path) === request && !request.signal.aborted) {
            setBranches(current => new Map(current).set(path, result ?? { error: 'unavailable' }));
          }
        } finally { if (requests.current.get(path) === request) requests.current.delete(path); }
      }
      const canOpen = entry => complete && known(entry, 'file');
      const options = skillTreeOptions(t);
      return h('div', { className: 'wpi-skill-tree' },
        renderFactorySlot ? renderFactorySlot('sidebar.files.tree', { root: '', entries, expanded, directories, onToggle, canOpen,
          onOpen: entry => { if (!opening && canOpen(entry)) return onFile(entry.path.slice(SKILL_TREE_ROOT.length + 1)); } }, options) : options.fallback,
        h('hr', { className: 'wpi-tree-divider' }));
    }

    function SkillCard({ skill, action, disabled, deleting, controller, onOpen, onDelete, opening, complete, treeGeneration, renderFactorySlot, t }) {
      const id = useId();
      const [expanded, setExpanded] = useState(false);
      const [confirmation, setConfirmation] = useState(null);
      const [openError, setOpenError] = useState(null);
      const confirmRef = useRef(null);
      const deleteRef = useRef(null);
      const summaryRef = useRef(null);
      const editable = skill.editable;
      const expandable = editable || Boolean(skill.tree);
      async function preview(relativeFile) {
        setOpenError(null);
        const error = await onOpen(skill, relativeFile);
        if (error) setOpenError(error);
      }
      const invocation = skillInvocationStatus(skill.invocation);
      const status = t(`skills.status.${invocation}`);
      const author = displayText(skill.metadata?.author);
      const version = displayText(skill.metadata?.version);
      const confirming = confirmation !== null && confirmation === skill.revision;
      useLayoutEffect(() => { if (confirming) confirmRef.current?.focus(); }, [confirming]);
      function cancelDelete() {
        setConfirmation(null);
        requestAnimationFrame(() => deleteRef.current?.focus());
      }
      const copy = [
        h('span', { key: 'name', id: `${id}-skill`, className: 'wpi-skill-name', dir: 'auto' }, skill.name),
        h('span', { key: 'description', className: 'wpi-skill-description', dir: 'auto' }, skill.description),
        (author || version) && h('span', { key: 'meta', className: 'wpi-note wpi-meta' },
          author && h('span', { dir: 'auto' }, t('skills.author', { value: author })),
          version && h('span', { dir: 'auto' }, t('skills.version', { value: version }))),
      ];
      const dot = h('span', { className: 'wpi-skill-state', 'data-state': invocation, 'aria-hidden': true, title: status });
      return h('li', { className: `wpi-skill-card wpi-grid${editable ? '' : ' wpi-skill-card-readonly'}` },
        h('div', { className: 'wpi-card-head' },
          expandable ? h('button', { type: 'button', className: 'wpi-card-summary', ref: summaryRef,
            'aria-expanded': expanded, 'aria-controls': `${id}-controls`, 'aria-labelledby': `${id}-skill`,
            'aria-describedby': `${id}-status`, title: `${t(expanded ? 'skills.collapse' : 'skills.expand')} · ${status}`, onClick() {
              if (expanded) setConfirmation(null);
              setExpanded(!expanded);
            } },
            dot, h('span', { className: 'wpi-card-copy' }, copy))
            : h('div', { className: 'wpi-card-summary wpi-card-readonly' }, dot,
              h('span', { className: 'wpi-card-copy' }, copy)),
          h('span', { id: `${id}-status`, className: 'wpi-visually-hidden' }, status),
          skillPreviewPath(skill) && h(SkillIconButton, { icon: 'eye', label: t('skills.open'),
            name: skill.name, disabled: opening, onClick: () => preview() })),
         openError && h('p', { className: 'wpi-error', role: 'alert' }, renderSkillError(openError, t)),
        expandable && h('div', { id: `${id}-controls`, className: 'wpi-card-controls', hidden: !expanded },
          editable && h('div', { className: 'wpi-skill-settings' },
            h(SkillSwitch, { label: t('skills.model'), checked: skill.invocation.modelInvocable, name: skill.name, disabled: disabled || confirming || opening,
              onChange: (enabled) => controller.toggle(skill.id, 'disableModelInvocation', !enabled) }),
            h(SkillSwitch, { label: t('skills.human', { command: `/${skill.name}` }), checked: skill.invocation.userInvocable, name: skill.name, disabled: disabled || confirming || opening,
              onChange: (enabled) => controller.toggle(skill.id, 'userInvocable', enabled) })),
          expanded && skill.tree && h(SkillTree, { key: treeGeneration, skill, controller, complete,
            onFile: preview, opening, renderFactorySlot, t }),
          editable && (confirming ? h('div', { className: 'wpi-notice wpi-replace wpi-delete-confirm', role: 'group', 'aria-labelledby': `${id}-delete`,
            onKeyDown(event) {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.stopPropagation();
              cancelDelete();
            } },
            h('p', { id: `${id}-delete`, ref: confirmRef, tabIndex: -1 }, t(skill.id.startsWith('dir/') ? 'skills.deleteFolder' : 'skills.deleteFile', { name: skill.name })),
            h('div', { className: 'wpi-actions' },
              h(Button, { small: true, onClick: cancelDelete }, t('skills.keepFile')),
              h(Button, { small: true, danger: true, disabled: disabled || opening, onClick: () => {
                summaryRef.current?.focus({ preventScroll: true });
                setConfirmation(null);
                void onDelete(skill.id, confirmation, summaryRef.current);
              } }, t('skills.delete'))))
            : h('div', { className: 'wpi-skill-actions' }, h(SkillIconButton, { icon: 'trash', label: t('skills.delete'),
              name: skill.name, buttonRef: deleteRef, disabled: disabled || opening,
              onClick: () => setConfirmation(skill.revision) })))),
        action?.busy && h('p', { className: 'wpi-note', role: 'status' }, t(deleting ? 'skills.deleting' : 'skills.updating')),
        action?.error && h('p', { className: 'wpi-error', role: 'alert' }, renderSkillError(action.error, t)));
    }

    function FilterTabs({ id, label, options, value, onChange, scrollable = false, disabled = false }) {
      return h('div', { className: 'wpi-filter-tabs', role: 'tablist', 'aria-label': label, 'data-scrollable': scrollable || undefined,
        onKeyDown(event) {
          if (disabled) return;
          const index = options.findIndex(option => option.id === value);
          const next = { ArrowRight: (index + 1) % options.length, ArrowLeft: (index + options.length - 1) % options.length,
            Home: 0, End: options.length - 1 }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          const target = event.currentTarget.children[next];
          if (scrollable) {
            target?.focus({ preventScroll: true });
            target?.scrollIntoView?.({ inline: 'nearest', block: 'nearest', container: 'nearest' });
          } else target?.focus();
          onChange(options[next].id);
        },
      }, options.map(option => h('button', { type: 'button', role: 'tab', key: option.id,
        id: `${id}-${option.id}`, 'aria-selected': value === option.id, 'aria-controls': `${id}-panel-${option.id}`,
        tabIndex: !disabled && value === option.id ? 0 : -1, className: 'wpi-tab', disabled, onClick: () => { if (!disabled) onChange(option.id); } }, option.label)));
    }

    function SkillSection({ controller, onOpen, opening, visible, renderFactorySlot, t }) {
      const id = useId();
      const fileInput = useRef(null);
      const installButton = useRef(null);
      const replaceQuestion = useRef(null);
      const importArea = useRef(null);
      const [group, setGroup] = useState('local');
      const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
      const replacement = state?.replacement;
      const importing = state?.importing;
      function focusIsInImport() {
        const area = importArea.current;
        if (!visible || area?.closest('[hidden]')) return false;
        const doc = area?.ownerDocument;
        return Boolean(doc && (!doc.activeElement || doc.activeElement === doc.body || area.contains(doc.activeElement)));
      }
      function restoreImportFocus() {
        requestAnimationFrame(() => { if (focusIsInImport()) installButton.current?.focus(); });
      }
      useLayoutEffect(() => {
        if (replacement && focusIsInImport()) replaceQuestion.current?.focus();
      }, [replacement]);
      const pendingText = importing?.phase === 'uploading'
        ? t('skills.uploading', { percent: importing.percent })
        : importing ? t(`skills.${importing.phase}`) : null;
      async function deleteSkill(id, revision, summary) {
        const fallback = installButton.current;
        await controller.remove(id, revision);
        requestAnimationFrame(() => {
          const doc = fallback?.ownerDocument;
          if (fallback?.isConnected && !summary?.isConnected && doc?.activeElement === doc.body) fallback.focus();
        });
      }
      const items = state?.items ?? [];
      const orderedItems = items.filter(skill => skill.origin === group);
      const itemIds = new Set(items.map((row) => row.id));
      const detachedError = state ? Array.from(state.rows).find(([key, action]) => !itemIds.has(key) && action.error)?.[1].error : null;
      return h('section', { className: 'wpi-skills wpi-grid', 'aria-labelledby': `${id}-skills` },
        h('div', { className: 'wpi-actions wpi-skills-heading', ref: importArea },
          h('h3', { id: `${id}-skills`, className: 'wpi-section-heading' }, t('tabs.skills')),
          group === 'local' && h(Button, { small: true, buttonRef: installButton, disabled: opening || !state || Boolean(importing || replacement || state.deleting),
            onClick: () => fileInput.current?.click() }, t('skills.install')),
          h('input', { type: 'file', hidden: true, accept: '.zip,application/zip', ref: fileInput, 'aria-label': t('skills.archive'),
            onChange(event) {
              const selected = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (selected) void controller.import(selected);
            } })),
        h(FilterTabs, { id, label: t('tabs.skills'), value: group, onChange: setGroup,
          options: ['local', 'inherited'].map(id => ({ id, label: t(`skills.${id}`) })) }),
        h('p', { className: 'wpi-note' }, t('skills.newSessions')),
        group === 'local' && h('p', { className: 'wpi-note' }, t('skills.limit')),
        opening && h('p', { className: 'wpi-note', role: 'status' }, t('skills.opening')),
        (!state || state.loading) && h('p', { className: 'wpi-note', role: 'status' }, t(state?.items ? 'skills.refreshing' : 'skills.loading')),
        state?.listError && h('div', { className: 'wpi-actions' },
          h('p', { className: 'wpi-error', role: 'alert' }, renderSkillError(state.listError, t)),
          h(Button, { onClick: () => { void controller.refresh(); } }, t('retry'))),
        state?.items && !state.complete && !state.listError && h('div', { className: 'wpi-actions' },
          h('p', { className: 'wpi-note', role: 'status' }, t('skills.incomplete')),
          h(Button, { small: true, disabled: state.loading, onClick: () => { void controller.refresh(); } }, t('retry'))),
        pendingText && h('p', { className: 'wpi-note', role: 'status' }, pendingText),
        importing && h('progress', { className: 'wpi-skills-progress', max: 100, 'aria-label': pendingText,
          ...(importing.phase === 'uploading' ? { value: importing.percent } : {}) }),
        state?.importError && h('p', { className: 'wpi-error', role: 'alert' }, renderSkillError(state.importError, t)),
        state?.feedback && h('p', { className: 'wpi-note', role: 'status' }, t(`skills.${state.feedback}`)),
        detachedError && h('p', { className: 'wpi-error', role: 'alert' }, renderSkillError(detachedError, t)),
        replacement && h('div', { className: 'wpi-notice wpi-replace', role: 'group', 'aria-labelledby': `${id}-replace` },
          h('p', { id: `${id}-replace`, tabIndex: -1, ref: replaceQuestion, role: 'status' }, t('skills.replaceQuestion', { name: replacement.name })),
          h('div', { className: 'wpi-actions' },
            h(Button, { small: true, disabled: Boolean(importing), onClick: () => {
              controller.cancelReplacement();
              restoreImportFocus();
            } }, t('skills.keep')),
            h(Button, { small: true, primary: true, disabled: opening || Boolean(importing || state.rows.get(replacement.id)?.busy),
              onClick: () => {
                void controller.replace().then(restoreImportFocus);
              } }, t('skills.replace')))),
        ['local', 'inherited'].map(key => h('div', { key, role: 'tabpanel', id: `${id}-panel-${key}`,
          'aria-labelledby': `${id}-${key}`, hidden: key !== group }, key === group && h('div', { className: 'wpi-grid' },
        state?.items && orderedItems.length === 0 && state.complete && !state.loading && !state.listError
          && h('p', { className: 'wpi-note' }, t('skills.empty')),
        orderedItems.length > 0 && h('ul', { className: 'wpi-skill-list wpi-grid' },
          orderedItems.map((skill) => h(SkillCard, { key: skill.tree?.key ?? skill.name, skill, controller, t, onOpen, onDelete: deleteSkill, opening, complete: state.complete, treeGeneration: state.treeGeneration, renderFactorySlot,
            action: skill.editable ? state.rows.get(skill.id) : undefined, deleting: state.deleting === skill.id,
            disabled: Boolean(state.loading || state.listError || state.deleting || importing || replacement || state.rows.get(skill.id)?.busy) })))))));
    }

    function sourceUrl(workspaceId, name, download = false) {
      const query = new URLSearchParams({ workspaceId, ...(name === undefined ? {} : { name }) });
      return `${SOURCES_API}${download ? '/download' : ''}?${query}`;
    }

    async function sourceRequest(url, method, signal, body, contentType) {
      try {
        const response = await fetch(url, { method, signal: AbortSignal.any([signal, AbortSignal.timeout(method === 'POST' ? 60_000 : TIMEOUT_MS)]),
          cache: 'no-store', credentials: 'same-origin', ...(body === undefined ? {} : { body, headers: { 'Content-Type': contentType } }) });
        if (response.status === 401 || response.status === 403) return { error: 'access-denied' };
        if (response.status === 413) return { error: 'source-too-large' };
        const data = await response.json();
        return response.ok && data && typeof data === 'object' ? data : { error: data?.error ?? 'unavailable' };
      } catch { return { error: 'unavailable' }; }
    }

    function sourceError(t, code) {
      return ['access-denied', 'source-exists', 'source-conflict', 'source-not-found', 'source-too-large', 'invalid-request', 'unsupported-file', 'too-many-sources', 'busy'].includes(code)
        ? t(`sources.error.${code}`) : t('sourcesUnavailable');
    }

    function SourcesSection({ workspaceId, canPreview, onOpen, opening, disabled, busy, onBusy, t }) {
      const id = useId();
      const picker = useRef(null);
      const sectionRef = useRef(null);
      const confirmButton = useRef(null);
      const deleteTrigger = useRef(null);
      const io = useRef(null);
      const writing = useRef(false);
      const [rows, setRows] = useState(null);
      const [loading, setLoading] = useState(true);
      const [listError, setListError] = useState(null);
      const [results, setResults] = useState([]);
      const [confirm, setConfirm] = useState(null);
      const [previewError, setPreviewError] = useState(null);
      useLayoutEffect(() => { if (confirm) confirmButton.current?.focus(); }, [confirm]);
      function finishConfirmation(deleting = false) {
        const target = deleting ? sectionRef.current : deleteTrigger.current;
        setConfirm(null);
        target?.focus({ preventScroll: true });
        deleteTrigger.current = null;
      }
      async function refresh(signal) {
        setLoading(true);
        const result = await sourceRequest(sourceUrl(workspaceId), 'GET', signal);
        if (signal.aborted) return;
        if (Array.isArray(result.sources)) { setRows(result.sources); setListError(null); }
        else setListError(result.error ?? 'unavailable');
        setLoading(false);
      }
      useLayoutEffect(() => {
        const controller = new AbortController();
        io.current = controller;
        void refresh(controller.signal);
        return () => { io.current = null; controller.abort(); };
      }, [workspaceId]);
      async function update(operation) {
        if (!io.current || writing.current || loading || disabled) return;
        const { signal } = io.current;
        writing.current = true;
        onBusy(true);
        try {
          const messages = await operation(signal);
          if (signal.aborted) return;
          setResults(messages);
          await refresh(signal);
        } finally {
          writing.current = false;
          if (!signal.aborted) onBusy(false);
        }
      }
      async function download(row) {
        if (!io.current || writing.current || loading || disabled || opening) return;
        const { signal } = io.current;
        writing.current = true;
        onBusy(true);
        try {
          const response = await fetch(sourceUrl(workspaceId, row.name, true), { cache: 'no-store', credentials: 'same-origin',
            signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) });
          if (!response.ok || response.headers.get('content-type')?.split(';', 1)[0] !== 'application/octet-stream') {
            const data = await response.json().catch(() => null);
            setResults([{ name: row.name, error: data?.error ?? (response.status === 401 || response.status === 403 ? 'access-denied' : 'unavailable') }]);
            return;
          }
          const blob = await response.blob();
          if (signal.aborted) return;
          const url = URL.createObjectURL(blob);
          try {
            const link = document.createElement('a');
            link.href = url;
            link.download = row.name;
            link.click();
          } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
        } catch { if (!signal.aborted) setResults([{ name: row.name, error: 'unavailable' }]); }
        finally {
          writing.current = false;
          if (!signal.aborted) onBusy(false);
        }
      }
      function upload(event) {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        if (!files.length) return;
        void update(async (signal) => {
          const messages = [];
          for (const file of files) {
            if (signal.aborted) break;
            const result = file.size > MAX_SOURCE_BYTES ? { error: 'source-too-large' }
              : await sourceRequest(sourceUrl(workspaceId, file.name), 'POST', signal, file, 'application/octet-stream');
            messages.push({ name: file.name, error: result.source ? null : result.error ?? 'unavailable' });
          }
          return messages;
        });
      }
      function remove(row) {
        finishConfirmation(true);
        void update(async (signal) => {
          const result = await sourceRequest(SOURCES_API, 'DELETE', signal,
            JSON.stringify({ workspaceId, name: row.name, revision: row.revision }), 'application/json');
          return [{ name: row.name, error: result.deleted ? null : result.error ?? 'unavailable', deleted: true }];
        });
      }
      function sourceSize(bytes) {
        const [divisor, unit] = bytes >= 1_000_000 ? [1_000_000, 'sourcesMegabyte']
          : bytes >= 1_000 ? [1_000, 'sourcesKilobyte'] : [1, 'sourcesByte'];
        const amount = new Intl.NumberFormat(t('sourcesSizeLocale'), { maximumFractionDigits: 1 }).format(bytes / divisor);
        return `${amount}\u00a0${t(unit)}`;
      }
      function sourceName(name) {
        const dot = name.lastIndexOf('.');
        const extension = dot > 0 && dot < name.length - 1;
        const chars = Array.from(name);
        const start = extension ? name.slice(0, dot) : chars.length > 4 ? chars.slice(0, -4).join('') : name;
        const end = extension ? name.slice(dot) : chars.length > 4 ? chars.slice(-4).join('') : '';
        return h('span', { className: 'wpi-skill-name wpi-source-name', dir: 'auto', title: name },
          h('span', { className: 'wpi-visually-hidden' }, name),
          h('span', { className: 'wpi-source-name-start', 'aria-hidden': true }, start),
          end && h('span', { className: 'wpi-source-name-end', 'aria-hidden': true }, end));
      }
      const unavailable = disabled || busy || opening;
      function sourceAction(action, icon, label, name, onClick) {
        return h('button', { type: 'button', 'data-action': action, disabled: unavailable || loading, title: label,
          'aria-label': `${label} — ${name}`, className: `wpi-button wpi-icon-button${action === 'delete' ? ' wpi-danger' : ''}`, onClick },
        h(StockIcon, { name: icon }));
      }
      return h('section', { ref: sectionRef, tabIndex: -1, className: 'wpi-source-section wpi-grid', 'aria-labelledby': `${id}-sources` },
        h('div', { className: 'wpi-actions wpi-skills-heading' },
          h('h3', { id: `${id}-sources`, className: 'wpi-section-heading' }, t('sources')),
          h(Button, { small: true, disabled: unavailable || loading || !rows, onClick: () => picker.current?.click() }, t('sourcesAdd')),
          h('input', { ref: picker, type: 'file', hidden: true, multiple: true, onChange: upload })),
        (busy || loading) && h('p', { className: 'wpi-note', role: 'status' }, t(busy ? 'sourcesWorking' : 'sourcesLoading')),
        listError && h('div', { className: 'wpi-actions' },
          h('p', { className: 'wpi-error', role: 'alert' }, sourceError(t, listError)),
          h(Button, { small: true, disabled: unavailable || loading, onClick: () => { if (io.current) void refresh(io.current.signal); } }, t('retry'))),
        results.map(({ name, error, deleted }, index) => h('p', { key: index, dir: 'auto', className: error ? 'wpi-error' : 'wpi-note', role: error ? 'alert' : 'status' },
          `${name}: ${error ? sourceError(t, error) : t(deleted ? 'sourceDeleted' : 'sourceAdded')}`)),
        previewError && h('p', { className: 'wpi-error', role: 'alert' }, t('sourcesOpenFailed')),
        !loading && rows?.length === 0 && h('p', { className: 'wpi-note' }, t('sourcesEmpty')),
        Boolean(rows?.length) && h('ul', { className: 'wpi-skill-list wpi-grid' }, rows.map((row) => h('li', { key: row.name, className: 'wpi-skill-card wpi-grid' },
          h('div', { className: 'wpi-source-row' },
            h('div', { className: 'wpi-card-copy' }, sourceName(row.name),
              h('span', { className: 'wpi-note' }, sourceSize(row.bytes))),
            h('div', { className: 'wpi-source-actions' },
              canPreview && sourceAction('open', 'eye-outline-regular', t('sourcesOpen'), row.name, async () => {
                setPreviewError(null);
                const error = await onOpen(row);
                if (error) setPreviewError(error);
              }),
              sourceAction('download', 'download-outline-regular', t('sourcesDownload'), row.name, () => { if (!writing.current) void download(row); }),
              sourceAction('delete', 'trash-outline-regular', t('sourcesDelete'), row.name, (event) => {
                deleteTrigger.current = event.currentTarget;
                setConfirm(row);
              }))),
          confirm?.name === row.name && h('div', { className: 'wpi-notice wpi-replace', role: 'group',
            'aria-label': t('sourcesDeleteQuestion', { name: row.name }), onKeyDown(event) {
              if (event.key === 'Escape' && !event.nativeEvent?.isComposing) { event.preventDefault(); event.stopPropagation(); finishConfirmation(); }
            } },
            h('p', null, t('sourcesDeleteQuestion', { name: row.name })),
            h('div', { className: 'wpi-actions' }, h(Button, { small: true, buttonRef: confirmButton, onClick: () => finishConfirmation() }, t('cancel')),
              h(Button, { small: true, danger: true, disabled: unavailable || loading, onClick: () => remove(confirm) }, t('sourcesDelete'))))))));
    }

    function HookPreviewFields({ draft, patch, rule, disabled, t, name }) {
      const modes = rule ? ['legacy', 'wait', ...(rule.waitOnly ? [] : ['background'])] : [];
      const structured = rule && draft.mode !== 'legacy';
      const field = (key, render) => h('label', { className: 'wpi-field', key },
        h('span', null, t(`hooks.preview.${key}`)), render(`${t(`hooks.preview.${key}`)} — ${name}`));
      const select = (key, values, names = key) => field(key, label => h('select', {
        className: 'wpi-mode-select', 'aria-label': label, disabled, value: draft[key],
        onChange: e => patch({ [key]: e.target.value }),
      }, values.map(value => h('option', { key: value, value }, t(`hooks.preview.${names}.${value}`)))));
      const input = (key, props) => field(key, label => h('input', { className: 'wpi-hook-preview-input',
        'aria-label': label, disabled, value: draft[key], onChange: e => patch({ [key]: e.target.value }), ...props }));
      if (!draft.event) return null;
      const actions = draft.mode === 'background' ? ['laterContext'] : rule?.actions;
      return h('div', { className: 'wpi-grid wpi-hook-preview-fields' },
        h('div', { className: 'wpi-hook-preview-controls' },
          modes.length > 0 && select('mode', modes),
          structured && rule.filter && input('filter', { type: 'text', placeholder: t('hooks.preview.allTools') }),
          structured && input('timeout', { type: 'number', min: 1, max: 10 }),
          structured && rule.block && draft.mode === 'wait' && select('failure', ['open', 'block'])),
        structured ? h('div', { className: 'wpi-notice wpi-grid' },
          h('div', null, h('strong', null, t('hooks.preview.receives')), ' ', t(`hooks.preview.${rule.input}`)),
          h('div', null, h('strong', null, t('hooks.preview.applies')), h('ul', null,
            actions.map(action => h('li', { key: action }, t(`hooks.preview.${action}`))))))
          : h('p', { className: 'wpi-note' }, t('hooks.preview.legacyNote')));
    }

    function HookCard({ script, list, controller, disabled, confirming, onAction, onAskDelete, onCancelDelete,
      cancelRef, consentId, onOpen, opening, t }) {
      const id = useId();
      const [previewError, setPreviewError] = useState(null);
      const enabled = script.status === 'enabled';
      const needsConfirmation = script.status === 'needs-confirmation';
      const event = enabled && list.events.includes(script.event) ? script.event : '';
      const target = { name: script.name, revision: list.revision, scriptRevision: script.revision };
      const [draft, setDraft] = useState(() => ({ event: event || '', mode: script.mode ?? 'legacy',
        filter: script.filter ?? '', timeout: script.timeout ?? 5, failure: script.failure ?? 'open' }));
      const preview = controller.preview;
      const rule = PREVIEW_HOOK_EVENTS[draft.event];
      const locked = disabled || confirming || opening;
      const patch = change => setDraft(value => ({ ...value, ...change }));
      const savePreview = () => {
        if (locked || (rule && draft.mode !== 'legacy' && (!Number.isInteger(Number(draft.timeout)) || draft.timeout < 1 || draft.timeout > 10))) return;
        return onAction(() => controller.savePreview(target, draft.event, {
          mode: rule ? draft.mode : 'legacy', filter: rule?.filter && draft.mode !== 'legacy' ? draft.filter : '',
          timeout: Number(draft.timeout) || 5, failure: rule?.block && draft.mode === 'wait' ? draft.failure : 'open',
        }), script.name);
      };
      return h('li', { className: 'wpi-skill-card wpi-grid', tabIndex: -1, 'data-hook-name': script.name,
        'aria-labelledby': `${id}-name`, 'aria-describedby': `${id}-status` },
        h('div', { className: 'wpi-hook-row' },
          h('div', { className: 'wpi-hook-title' },
            h('span', { className: 'wpi-skill-state', 'data-state': enabled ? 'enabled' : 'disabled', 'aria-hidden': true }),
            h('div', { className: 'wpi-card-copy' },
              h('span', { id: `${id}-name`, className: 'wpi-skill-name', title: script.name, dir: 'auto' }, script.name),
              h('span', { id: `${id}-status`, className: 'wpi-note wpi-hook-status' }, t(`hooks.status.${script.status}`)))),
          h('div', { className: 'wpi-hook-controls' },
            list.events.length > 0 && h('div', { className: 'wpi-mode-control' },
              h('select', { className: 'wpi-mode-select', disabled: locked, value: preview ? draft.event : event,
                'aria-label': `${t('hooks.event')} — ${script.name}`,
                'aria-describedby': needsConfirmation ? `${consentId} ${id}-review` : consentId,
                onChange: e => preview ? patch({ event: e.target.value, failure: 'open',
                  mode: !PREVIEW_HOOK_EVENTS[e.target.value] ? 'legacy' : PREVIEW_HOOK_EVENTS[e.target.value].waitOnly && draft.mode === 'background' ? 'wait' : draft.mode })
                  : onAction(() => controller.setEvent(target, e.target.value || null), script.name) },
                h('option', { value: '' }, t('hooks.select-event')),
                list.events.map(key => h('option', { key, value: key }, t(`hooks.event.${key}`)))),
              h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
                h('path', { d: 'm4.5 6.25 3.5 3.5 3.5-3.5', fill: 'none', stroke: 'currentColor',
                  strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' }))),
            !preview && h(SkillIconButton, { icon: 'eye', label: t('hooks.open'), name: script.name, disabled: disabled || confirming || opening,
              onClick: async () => { setPreviewError(null); setPreviewError(await onOpen(script)); } }),
            h(SkillIconButton, { icon: 'trash', label: t('hooks.delete'), name: script.name, disabled: disabled || opening,
              onClick: e => onAskDelete(target, e.currentTarget) }))),
        preview && h(HookPreviewFields, { draft, patch, rule, disabled: locked, t, name: script.name }),
        preview && h('div', { className: 'wpi-actions' }, h(Button, { small: true, disabled: locked,
          'aria-label': `${t('hooks.preview.save')} — ${script.name}`, onClick: savePreview }, t('hooks.preview.save'))),
        needsConfirmation && h('p', { id: `${id}-review`, className: 'wpi-note' }, t('hooks.needs-confirmation-note')),
        previewError && h('p', { className: 'wpi-error', role: 'alert' }, t(previewError)),
        confirming && h('div', { className: 'wpi-notice wpi-replace', role: 'group', 'aria-labelledby': `${id}-delete` },
          h('p', { id: `${id}-delete` }, t('hooks.delete-question', { name: script.name })),
          h('div', { className: 'wpi-actions' },
            h(Button, { small: true, buttonRef: cancelRef, onClick: onCancelDelete, 'aria-describedby': `${id}-delete` }, t('cancel')),
            h(Button, { small: true, danger: true, onClick: () => onAction(controller.remove, script.name) }, t('hooks.delete')))));
    }

    function HookSection({ state, controller, isBlocked, disabled, deleteTrigger, onCancelDelete, onOpen, opening, t }) {
      const id = useId();
      const section = useRef(null);
      const picker = useRef(null);
      const addButton = useRef(null);
      const refreshButton = useRef(null);
      const cancelRef = useRef(null);
      const focusRequest = useRef(null);
      const confirmation = state?.confirmation;
      const list = state?.list;
      useLayoutEffect(() => {
        if (confirmation) cancelRef.current?.focus();
        else if (deleteTrigger.current) {
          deleteTrigger.current.focus({ preventScroll: true });
          deleteTrigger.current = null;
        }
      }, [confirmation]);
      const rows = () => Array.from(section.current?.querySelectorAll('[data-hook-name]') ?? []);
      useLayoutEffect(() => {
        if (state.mutating || !focusRequest.current) return;
        const { name, index, anchored } = focusRequest.current;
        focusRequest.current = null;
        const panel = section.current;
        const doc = panel?.ownerDocument;
        if (!doc || panel.closest('[hidden]') || (doc.activeElement !== anchored && doc.activeElement !== doc.body)) return;
        const cards = rows();
        const sameRow = cards.find((card) => card.dataset.hookName === name);
        const target = sameRow ?? cards[Math.min(index, cards.length - 1)] ?? (list ? addButton.current : refreshButton.current);
        if (target !== doc.activeElement) target?.focus();
      }, [state]);
      function run(action, name) {
        if (isBlocked() || controller.getSnapshot()?.loading) return;
        deleteTrigger.current = null;
        if (name) {
          const cards = rows();
          const index = cards.findIndex((card) => card.dataset.hookName === name);
          const anchored = cards[index];
          if (anchored) {
            anchored.focus({ preventScroll: true });
            focusRequest.current = { name, index, anchored };
          }
        }
        return action();
      }
      function askDelete(target, trigger) {
        if (isBlocked()) return;
        deleteTrigger.current = trigger;
        controller.askDelete(target);
      }
      const controlsDisabled = disabled || !list || Boolean(confirmation);
      const refreshDisabled = disabled || state.loading || Boolean(confirmation);
      return h('section', { ref: section, className: 'wpi-grid wpi-hook-section', 'aria-labelledby': `${id}-hooks` },
        h('div', { className: 'wpi-actions wpi-skills-heading' },
          h('h3', { id: `${id}-hooks`, className: 'wpi-section-heading' }, t('tabs.hooks')),
          h('div', { className: 'wpi-actions' },
            h(Button, { small: true, buttonRef: refreshButton, 'aria-disabled': refreshDisabled,
              onClick: () => { if (!refreshDisabled) return run(controller.refresh); } }, t(!list && state.error ? 'retry' : 'hooks.refresh')),
            h(Button, { small: true, buttonRef: addButton, disabled: !list, 'aria-disabled': controlsDisabled,
              onClick: () => { if (!controlsDisabled && !isBlocked()) picker.current?.click(); } }, t('hooks.add'))),
          h('input', { ref: picker, type: 'file', hidden: true, accept: '.sh', 'aria-label': t('hooks.file'), onChange(e) {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) return run(() => controller.upload(file));
          } })),
        controller.preview && h('p', { className: 'wpi-notice' }, t('hooks.preview.notice')),
        list && !controller.preview && h('p', { className: 'wpi-note' }, t('hooks.immediate'), ' ', t('hooks.snapshot')),
        list && !controller.preview && (list.events.length ? list.scripts.length > 0 && h('p', { id: `${id}-consent`, className: 'wpi-note' },
          t('hooks.consent'),
          list.events.includes('file-tool-succeeded') && ` ${t('hooks.file-tool-note')}`,
          list.events.includes('agent/assistant-stream') && ` ${t('hooks.stream-note')}`)
          : h('p', { className: 'wpi-note' }, t('hooks.no-events'))),
        h('p', { className: 'wpi-note wpi-hook-feedback', role: 'status', 'aria-atomic': true },
          state.loading ? t('hooks.loading') : state.mutating ? t('hooks.updating')
            : state.feedback ? t(`hooks.feedback.${state.feedback.kind}`, { name: state.feedback.name }) : null),
        state.error && h('p', { className: 'wpi-error', role: 'alert' }, t(`hooks.error.${state.error}`)),
        list?.scripts.length === 0 && h('p', { className: 'wpi-note' }, t('hooks.empty')),
        Boolean(list?.scripts.length) && h('ul', { className: 'wpi-skill-list wpi-grid' }, list.scripts.map((script) => h(HookCard, {
          // Recreate the local selection when the script or its binding changes.
          key: JSON.stringify([script.name, script.revision, script.status, script.event]), script, list, controller, t, disabled: controlsDisabled,
          confirming: confirmation?.name === script.name, onAction: run, onAskDelete: askDelete, onCancelDelete, cancelRef, consentId: `${id}-consent`, onOpen, opening,
        }))));
    }

    function MemoryEntries({ state, controller, disabled, inactive, busyNow, visible, onOpen, opening, t, sectionRef }) {
      const id = useId();
      const [filter, setFilter] = useState('all');
      const [previewError, setPreviewError] = useState(null);
      const typeRef = useRef(null);
      const cancelDeleteRef = useRef(null);
      const triggerRef = useRef(null);
      const draft = state?.draft;
      const confirming = state?.confirmation;
      const busy = state?.loading || state?.mutating;
      const blocked = () => disabled || busyNow();
      const indexBlocked = memoryIndexBlocked(state?.list);
      const actionsDisabled = disabled || busy || !state?.list || Boolean(draft || confirming);
      const issue = draft && memoryDraftIssue(draft);
      const nameTaken = memoryNameTaken(state?.list, draft);
      const hadDraft = useRef(false);
      useLayoutEffect(() => {
        if (visible && draft && !hadDraft.current) typeRef.current?.focus();
        else if (visible && !draft && hadDraft.current) sectionRef.current?.focus();
        hadDraft.current = Boolean(draft);
      }, [Boolean(draft), visible]);
      useLayoutEffect(() => {
        if (confirming) cancelDeleteRef.current?.focus();
        else if (triggerRef.current) {
          if (visible) triggerRef.current.focus();
          triggerRef.current = null;
        }
      }, [confirming]);
      function finishDelete() { controller.cancelDelete(); }
      function input(key, { multiline = false, ...props } = {}) {
        const fieldId = `${id}-${key}`;
        return h('div', { className: 'wpi-field' },
          h('label', { htmlFor: fieldId }, t(`memory.${key}`)),
          h(multiline ? 'textarea' : 'input', { id: fieldId, ...(multiline ? {} : { type: 'text' }),
            value: draft[key], readOnly: disabled || busy, className: multiline ? 'wpi-input' : 'wpi-name-input',
            dir: 'auto', onChange: (event) => controller.edit(key, event.target.value), ...props }));
      }
      const typeLabel = draft && h('div', { className: 'wpi-field' },
        h('label', { htmlFor: `${id}-type` }, t('memory.type')),
        h('div', { className: 'wpi-mode-control wpi-memory-type-control' },
          h('select', { id: `${id}-type`, ref: typeRef, className: 'wpi-mode-select', value: draft.type, required: true,
            disabled: disabled || busy, 'aria-describedby': draft.type ? `${id}-type-hint` : undefined,
            onChange: (event) => controller.edit('type', event.target.value) },
            h('option', { value: '', disabled: true }, t('memory.selectType')),
            memoryTypes.map((type) => h('option', { key: type, value: type }, t(`memory.type.${type}`)))),
          h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
            h('path', { d: 'm4.5 6.25 3.5 3.5 3.5-3.5', fill: 'none', stroke: 'currentColor',
              strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' }))),
        draft.type && h('p', { id: `${id}-type-hint`, className: 'wpi-note' }, t(`memory.typeHint.${draft.type}`)));
      const entries = state?.list?.entries;
      const categories = ['all', ...memoryTypes];
      const counts = Object.fromEntries(categories.map(type => [type, 0]));
      for (const row of entries ?? []) { counts.all++; counts[row.type]++; }
      const rows = filter === 'all' ? entries : entries?.filter(row => row.type === filter);
      return h('section', { className: `wpi-source-section wpi-grid${inactive ? ' wpi-memory-inactive' : ''}`, inert: inactive || undefined, ref: sectionRef, tabIndex: -1, 'aria-labelledby': `${id}-heading` },
        h('div', { className: 'wpi-actions wpi-skills-heading' },
          h('h3', { id: `${id}-heading`, className: 'wpi-section-heading' }, t('memory.entries')),
          h('div', { className: 'wpi-actions' },
            h(Button, { small: true, disabled: disabled || !state || busy || Boolean(confirming), onClick: () => { if (!blocked()) return controller.refresh(); } }, t('memory.refresh')),
            h(Button, { small: true, disabled: actionsDisabled || indexBlocked, onClick: () => { if (!blocked() && !indexBlocked) controller.add(); } }, t('memory.add')))),
        h('p', { className: 'wpi-note' }, t('memory.immediate')),
        h('p', { className: 'wpi-note wpi-hook-feedback', role: 'status' }, state?.loading ? t('memory.loading') 
          : state?.mutating ? t('memory.working') : state?.feedback ? t(`memory.${state.feedback}`) : ''),
        state?.listError && h('p', { className: 'wpi-error', role: 'alert' }, t(`memory.error.${memoryError(state.listError)}`)),
        state?.error && h('p', { className: 'wpi-error', role: 'alert' }, t(`memory.error.${memoryError(state.error)}`)),
        state?.partial && h('p', { className: 'wpi-notice wpi-warning', role: 'alert' }, t('memory.partial')),
        (state?.list?.indexStale || indexBlocked || state?.partial) && h('div', { className: 'wpi-notice wpi-warning wpi-replace' },
          (state?.list?.indexError || state?.list?.indexUnmanaged) ? h('p', null, t(`memory.error.${state.list.indexUnmanaged ? 'index-unmanaged' : state.list.indexError}`))
            : h('p', null, t('memory.indexStale')),
          h(Button, { small: true, disabled: disabled || busy || !state?.list || Boolean(confirming), onClick: () => { if (!blocked()) return controller.rebuild(); } },
            t('memory.rebuild'))),
        draft && h('form', { className: 'wpi-grid wpi-skill-card', 'aria-labelledby': `${id}-editor`, noValidate: true,
          onSubmit(event) { event.preventDefault(); if (!blocked() && !indexBlocked) return controller.save(); } },
          h('h3', { id: `${id}-editor`, className: 'wpi-section-heading' }, t('memory.newEntry')),
          typeLabel,
          input('title', { required: true }), input('description', { required: true }),
          input('name', { required: true, placeholder: `${draft.type || 'project'}-example.md` }),
          input('text', { multiline: true, spellCheck: false }),
          memoryDraftChanged(draft) && issue && h('p', { className: 'wpi-note' }, t(`memory.issue.${issue}`)),
          nameTaken && state.error !== 'memory-exists' && h('p', { className: 'wpi-error', role: 'alert' }, t('memory.error.memory-exists')),
          h('div', { className: 'wpi-actions' },
            h(Button, { small: true, disabled: disabled || busy, onClick: () => { controller.cancelDraft(); sectionRef.current?.focus(); } }, t('cancel')),
            h(Button, { small: true, primary: true, type: 'submit', disabled: disabled || busy || !state.list || indexBlocked || nameTaken || !memoryDraftChanged(draft) || Boolean(issue) }, t('memory.saveEntry')))),
        entries && h(FilterTabs, { id, label: t('memory.entries'), value: filter, scrollable: true, disabled: inactive,
           onChange: next => { controller.cancelDelete(); setPreviewError(null); setFilter(next); },
           options: categories.map(type => ({ id: type, label: `${type === 'all' ? t('memory.all') : t(`memory.type.${type}`)} (${counts[type]})` })) }),
         previewError && h('p', { className: 'wpi-error', role: 'alert' }, t(previewError)),
         entries && categories.map(key => h('div', { key, role: 'tabpanel', id: `${id}-panel-${key}`, 'aria-labelledby': `${id}-${key}`, hidden: key !== filter },
         key === filter && h('div', { className: 'wpi-grid' },
         !state?.loading && rows?.length === 0 && h('p', { className: 'wpi-note' }, t('memory.empty')),
        Boolean(rows?.length) && h('ul', { className: 'wpi-skill-list wpi-grid' }, rows.map((row) => h('li', { key: row.name, className: `wpi-skill-card wpi-grid${row.enabled ? '' : ' wpi-memory-paused'}` },
          h('div', { className: 'wpi-source-row' },
            h('div', { className: 'wpi-memory-title' },
              h('span', { className: 'wpi-skill-state', 'data-state': row.enabled ? 'enabled' : 'disabled', 'aria-hidden': true,
                title: t(row.enabled ? 'memory.entryEnabled' : 'memory.entryDisabled') }),
              h('div', { className: 'wpi-card-copy' },
                h('span', { className: 'wpi-skill-name', dir: 'auto' }, row.title),
                h('span', { className: 'wpi-skill-description', dir: 'auto' }, row.description),
                h('span', { className: 'wpi-note' }, t(`memory.type.${row.type}`)))),
             h('div', { className: 'wpi-actions' },
              h(SkillIconButton, { icon: 'eye', label: t('memory.open'), name: row.title, disabled: disabled || busy || opening || Boolean(confirming),
                onClick: async () => { if (!blocked()) { setPreviewError(null); setPreviewError(await onOpen(row)); } } }),
              h(SkillIconButton, { icon: 'trash', label: t('memory.delete'), name: row.title, disabled: actionsDisabled || indexBlocked,
                onClick: (event) => { if (!blocked() && !indexBlocked) { triggerRef.current = event.currentTarget; controller.askDelete(row); } } }))),
          confirming?.name === row.name && h('div', { className: 'wpi-notice wpi-replace wpi-delete-confirm', role: 'group',
            'aria-labelledby': `${id}-delete`, onKeyDown(event) {
              if (event.key !== 'Escape' || event.nativeEvent?.isComposing) return;
              event.preventDefault();
              event.stopPropagation();
              finishDelete();
            } },
            h('p', { id: `${id}-delete` }, t('memory.deleteQuestion', { name: row.title })),
            h('div', { className: 'wpi-actions' },
              h(Button, { small: true, buttonRef: cancelDeleteRef, onClick: () => finishDelete() }, t('memory.keep')),
              h(Button, { small: true, danger: true, disabled, onClick: () => {
                if (blocked()) return;
                triggerRef.current = null;
                sectionRef.current?.focus();
                return controller.remove();
              } }, t('memory.delete')))),
           h(SkillSwitch, { label: t('memory.entryToggle'), name: row.title, checked: row.enabled, disabled: actionsDisabled || indexBlocked,
             onChange: enabled => { if (!blocked()) return controller.setEnabled(row, enabled); } }))))))));
    }

    function WorkspaceSettingsDialog({ state, editor, skills, hooks, memory, tools, navigation, useWorkspaces, useSessions, useWorkspaceAccess, renderFactorySlot, t }) {
      const id = useId();
      const [{ active, visitedSkills }, setSection] = useState({ active: 'general', visitedSkills: false });
      const [showCloseHint, setShowCloseHint] = useState(false);
      const viewportNarrow = useSyncExternalStore(subscribeSettingsWidth, isNarrowSettings);
      const [compact, setCompact] = useState(false);
      const narrow = viewportNarrow || compact;
      const tabRefs = useRef({});
      const hookDeleteTrigger = useRef(null);
      const memoryPanelRef = useRef(null);
      const memoryEntriesRef = useRef(null);
      const memoryInstructionRef = useRef(null);
      const activeNavigation = useRef(null);
      const [opening, setOpening] = useState(false);
      const workspaces = useWorkspaces((snapshot) => snapshot.items);
      const archivedIds = useWorkspaces((snapshot) => snapshot.archivedSessionIds);
      const sessionRows = useSessions((snapshot) => snapshot.byId);
      const dialogRef = useRef(null);
      const generalPanelRef = useRef(null);
      const inputRef = useRef(null);
      const latestRef = useRef(null);
      const { base, draft, pending, error, review, feedback, opener, workspaceId } = state;
      const workspace = workspaces.find((row) => row.workspaceId === workspaceId);
      const [savedName, setSavedName] = useState(null);
      const [nameDraft, setNameDraft] = useState(null);
      const [nameStatus, setNameStatus] = useState(null);
      const [settingsSaving, setSettingsSaving] = useState(false);
      const [saveErrorFocus, setSaveErrorFocus] = useState(0);
      const saveInFlight = useRef(false);
      const [sourcesBusy, setSourcesBusy] = useState(false);
      const canRename = useWorkspaceAccess(workspaceId, 'workspace/rename');
      const workspaceName = savedName && (!workspace || workspace.updatedAt < savedName.updatedAt)
        ? savedName.title : workspace?.title ?? state.displayTitle ?? '';
      const displayTitle = savedName || (workspace && workspace.title !== 'default-workspace') ? workspaceName : state.displayTitle || workspaceName;
      const proposedName = nameDraft?.trim();
      const nameDirty = proposedName !== undefined && proposedName !== workspaceName;
      const instructionsDirty = Boolean(base && draft !== textareaText(base.text));
      const skillMutation = useSyncExternalStore(skills.subscribe, skills.isMutating);
      const hookState = useSyncExternalStore(hooks.subscribe, hooks.getSnapshot);
      const hookMutation = hookState?.mutating === true;
      const memoryState = useSyncExternalStore(memory.subscribe, memory.getSnapshot);
       const toolState = useSyncExternalStore(tools.subscribe, tools.getSnapshot);
       useLayoutEffect(() => tools.close, [tools, workspaceId]);
      const closingDisabled = settingsSaving || pending === 'saving' || skillMutation || hookMutation || memoryState?.mutating === true || opening || sourcesBusy;
      const settingsBlocked = () => closingDisabled || saveInFlight.current || activeNavigation.current
        || skills.isMutating() || hooks.isMutating() || memory.isMutating() || editor.getSnapshot()?.pending === 'saving';
      const latest = review?.file;
      const moved = latest && latest.path !== base.path;
      const { preferences, preferencesDraft, preferencesBusy, preferencesError } = state;
      const memoryAvailable = preferences?.memoryAvailable === true;
      const memoryEnabled = memoryAvailable && memoryChoice(state);
      const memoryDirty = memorySettingsChanged(state);
      const entryDirty = memoryDraftChanged(memoryState?.draft);
      const memoryInstruction = Object.hasOwn(preferencesDraft ?? {}, 'memoryInstruction') ? preferencesDraft.memoryInstruction : preferences?.memoryInstruction;
      const memoryDefault = preferences?.memoryDefaultInstruction ?? null;
      const memoryInstructionText = textareaText(memoryInstruction ?? memoryDefault ?? '');
      const instructionIssue = memoryInstructionChanged(state) ? memoryInstructionIssue(memoryInstruction) : null;
      const memoryToggleHint = memoryEnabled && (entryDirty ? 'memory.finishDraft' : instructionIssue ? 'memory.fixInstruction' : null);
      const entriesInactive = !memoryEnabled || preferences?.memoryEnabled !== true;
      const permissionPreset = Object.hasOwn(preferencesDraft ?? {}, 'permissionPreset') ? preferencesDraft.permissionPreset : preferences?.permissionPreset;
      const preferencesDirty = changedPreferences(state);
      const generalDirty = nameDirty || instructionsDirty || permissionChanged(state);
      const dirty = generalDirty || memoryDirty;
      const saveDisabled = closingDisabled || !dirty || entryDirty || (nameDirty && (!canRename || !proposedName))
        || (instructionsDirty && !canSave(state)) || (preferencesDirty && (!preferences || preferencesBusy))
        || (memoryDirty && (!memoryAvailable || Boolean(instructionIssue)));
      const canPreviewSources = Boolean(workspace?.sessionIds.some((sessionId) => sessionRows[sessionId]?.cwd === workspace.path && !archivedIds.includes(sessionId)));

      useLayoutEffect(() => {
        const dialog = dialogRef.current;
        const doc = dialog.ownerDocument;
        const previous = doc.activeElement;
        const Resize = doc.defaultView?.ResizeObserver;
        const observer = Resize ? new Resize(([record]) => setCompact(record.contentRect.width < 600)) : null;
        observer?.observe(dialog);
        tabRefs.current.general?.focus({ preventScroll: true });
        return () => {
          observer?.disconnect();
          activeNavigation.current?.abort();
          const active = doc.activeElement;
          // Closing settings must not steal focus from a different DSH surface.
          if (active && active !== doc.body && !dialog.contains(active)) return;
          const target = opener?.isConnected ? opener : previous;
          if (target?.isConnected) target.focus?.({ preventScroll: true });
        };
      }, [opener]);
      useLayoutEffect(() => {
        if (latest && active === 'general') latestRef.current?.focus();
        // A newly arrived comparison can take focus; returning to the tab must not.
      }, [latest]);
      useLayoutEffect(() => {
        const panel = active === 'general' ? generalPanelRef.current : active === 'memory' ? memoryPanelRef.current : null;
        if (showCloseHint && panel) panel.scrollTop = 0;
      }, [showCloseHint, active]);

      useLayoutEffect(() => {
        if (saveErrorFocus) {
          const panel = active === 'general' ? generalPanelRef.current : memoryPanelRef.current;
          panel?.focus({ preventScroll: true });
          if (panel) panel.scrollTop = 0;
        }
      }, [saveErrorFocus]);

      function showSaveError(section = 'general') {
        if (section === 'memory') editor.visitMemory();
        setSection({ active: section, visitedSkills });
        setSaveErrorFocus((value) => value + 1);
      }
      function selectTab(next, moveFocus = false) {
        if (settingsBlocked()) return;
        if (next === 'memory') editor.visitMemory();
        else memory.cancelDelete();
        if (next === 'skills' && !visitedSkills) skills.open(state.workspaceId);
         if (next === 'tools' && (active !== 'tools' || !tools.getSnapshot())) {
           const sessionId = navigation.sidebar()?.mounted?.getSnapshot();
           void tools.open({ workspaceId, ...(workspace?.sessionIds.includes(sessionId) && !archivedIds.includes(sessionId) ? { sessionId } : {}) });
         }
        if (next === 'hooks') {
          if (active !== 'hooks' || !hooks.getSnapshot()) hooks.open(workspaceId);
        } else {
          hookDeleteTrigger.current = null;
          hooks.cancelDelete();
        }
        if (next !== 'general') setShowCloseHint(false);
        setSection({ active: next, visitedSkills: visitedSkills || next === 'skills' });
        if (moveFocus) tabRefs.current[next]?.focus();
      }
      function navigateTabs(event) {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent?.isComposing) return;
        const available = SETTINGS_TABS;
        const index = available.findIndex(({ id }) => id === active);
        const last = available.length - 1;
        const rtl = event.currentTarget.matches(':dir(rtl)');
        const nextArrow = narrow ? (rtl ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown';
        const previousArrow = narrow ? (rtl ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp';
        let destination;
        if (event.key === 'Home') destination = 0;
        else if (event.key === 'End') destination = last;
        else if (event.key === nextArrow) destination = index === last ? 0 : index + 1;
        else if (event.key === previousArrow) destination = index === 0 ? last : index - 1;
        else return;
        event.preventDefault();
        event.stopPropagation();
        selectTab(available[destination].id, true);
      }
      function closeSettings() {
        if (settingsBlocked()) return;
        if (dirty || memory.hasDraft()) {
          selectTab(memory.hasDraft() || !generalDirty ? 'memory' : 'general', true);
          setShowCloseHint(true);
          return;
        }
        editor.cancel();
      }
      function dismiss(event) {
        event.preventDefault();
        event.stopPropagation();
        if (active === 'hooks' && hooks.getSnapshot()?.confirmation) {
          hooks.cancelDelete();
          return;
        }
        if (active === 'memory' && memory.getSnapshot()?.confirmation) {
          memory.cancelDelete();
          tabRefs.current.memory?.focus();
          return;
        }
        if (active === 'skills' && skills.getSnapshot()?.replacement && !closingDisabled) {
          skills.cancelReplacement();
          tabRefs.current.skills?.focus();
          return;
        }
        closeSettings();
      }
      function accept() {
        editor.accept();
        inputRef.current?.focus();
      }
      async function saveSettings(event) {
        event.preventDefault();
        if (saveDisabled || settingsBlocked() || memory.hasDraft()) return;
        saveInFlight.current = true;
        setSettingsSaving(true);
        try {
          // These are separate Host operations. Keep each successfully saved field as its new baseline.
          if (nameDirty) {
            setNameStatus(null);
            try {
              const renamed = await navigation.rename(workspaceId, proposedName);
              if (editor.getSnapshot()?.workspaceId !== workspaceId) return;
              setSavedName(renamed);
              setNameDraft(null);
              setNameStatus('nameSaved');
            } catch (issue) {
              const conflict = (issue?.rpcError?.code ?? issue?.code) === 'workspace/name-conflict'
                || issue?.message?.startsWith('workspace rename failed: workspace/name-conflict:');
              setNameStatus(conflict ? 'nameConflict' : 'nameFailed');
              showSaveError();
              return;
            }
          }
          if (editor.getSnapshot()?.workspaceId !== workspaceId) return;
          if (instructionsDirty && !await editor.save({ keepOpen: true })) {
            if (editor.getSnapshot()?.workspaceId === workspaceId) showSaveError();
            return;
          }
          if (preferencesDirty && !await editor.savePreferences()) {
            if (editor.getSnapshot()?.workspaceId === workspaceId) showSaveError(memoryDirty ? 'memory' : 'general');
            return;
          }
          if (editor.getSnapshot()?.workspaceId === workspaceId) setShowCloseHint(false);
        } finally {
          saveInFlight.current = false;
          setSettingsSaving(false);
        }
      }
      async function openFile(open) {
        const current = editor.getSnapshot();
        if (!current || settingsBlocked()) return 'open-failed';
        const controller = new AbortController();
        const sidebar = navigation.sidebar();
        activeNavigation.current = controller;
        setOpening(true);
        try {
          await open({ sidebar, workspaceUI: navigation.workspace(), workspaceId: current.workspaceId, workspaces,
            activeSession: sidebar?.mounted?.getSnapshot(), rows: sessionRows, archivedIds, signal: controller.signal });
        } catch { if (!controller.signal.aborted) return 'open-failed'; }
        finally {
          activeNavigation.current = null;
          if (!controller.signal.aborted) setOpening(false);
        }
      }
      const openSkill = (skill, relativeFile) => {
        const catalog = skills.getSnapshot();
        if (relativeFile !== undefined && (!catalog?.complete || !catalog.items?.includes(skill))) return 'open-failed';
        return openFile((options) => navigation.openSkill({ ...options, skill, relativeFile }));
      };
      const openWorkspaceFile = docPath => openFile(options => navigation.openDocument({ ...options, workspacePath: workspace.path,
        sessionIds: workspace.sessionIds, docPath, allowCreate: false }));
      const openHook = async script => {
        if (!canPreviewSources || !fileSegment(script.name) || !script.name.endsWith('.sh')) return 'hooks.no-preview';
        const reason = await openWorkspaceFile(`${HOOK_SCRIPTS_DIR}/${script.name}`);
        return reason ? 'sourcesOpenFailed' : null;
      };
      const openMemoryEntry = async row => {
        if (!canPreviewSources || !validMemoryName(row.name, row.type)) return 'memory.no-preview';
        const reason = await openWorkspaceFile(`memory/${row.name}`);
        return reason ? 'skills.error.open-failed' : null;
      };
      const openSource = (row) => {
        if (!canPreviewSources || row.relativePath !== `${SOURCES_DIR}/${row.name}`) return 'open-failed';
        return openWorkspaceFile(row.relativePath);
      };
      return h('section', {
        ref: dialogRef, className: 'dsh-wpi-dialog', role: 'dialog', 'data-compact': narrow || undefined, 'aria-labelledby': `${id}-title`,
        'aria-describedby': `${id}-workspace`,
        onKeyDown(event) { if (!event.defaultPrevented && event.key === 'Escape' && !event.nativeEvent.isComposing) dismiss(event); },
      }, h('style', null, styles),
      h('header', { className: 'wpi-header' },
        h('h2', { id: `${id}-title`, className: 'wpi-heading' }, t('settingsTitle')),
        h('p', { id: `${id}-workspace`, className: 'wpi-workspace', dir: 'auto', title: displayTitle }, displayTitle),
        h(CloseButton, { label: t('close'), disabled: closingDisabled, onClick: closeSettings })),
      h('div', { className: 'wpi-tabs', role: 'tablist', 'aria-label': t('settingsTabs'),
        'aria-orientation': narrow ? 'horizontal' : 'vertical', onKeyDown: navigateTabs },
        SETTINGS_TABS.map(({ id: tab, icon }) => {
          const tabDirty = (tab === 'general' && generalDirty) || (tab === 'memory' && (memoryDirty || entryDirty));
          return h('button', { key: tab, type: 'button', role: 'tab',
            id: `${id}-tab-${tab}`, className: 'wpi-tab', 'aria-controls': `${id}-panel-${tab}`,
            'aria-selected': active === tab, disabled: Boolean(closingDisabled && active !== tab),
            'aria-describedby': tabDirty ? `${id}-unsaved` : undefined,
            tabIndex: active === tab ? 0 : -1, ref: (node) => { tabRefs.current[tab] = node; },
            onClick: () => selectTab(tab, true),
          }, h(TabIcon, { name: icon }), h('span', null, t(`tabs.${tab}`)),
          tabDirty && h('span', { className: 'wpi-unsaved', title: t('unsaved'), 'aria-hidden': true }));
        })),
      (dirty || entryDirty) && h('span', { id: `${id}-unsaved`, hidden: true }, t('unsaved')),
      SETTINGS_TABS.map(({ id: tab }) => h('div', { key: tab, className: 'wpi-panel', role: 'tabpanel',
        id: `${id}-panel-${tab}`, 'aria-labelledby': `${id}-tab-${tab}`, hidden: active !== tab, tabIndex: 0,
        ref: tab === 'general' ? generalPanelRef : tab === 'memory' ? memoryPanelRef : undefined },
        tab === 'general' && h('div', { className: 'wpi-grid' },
        h('h3', { className: 'wpi-section-heading' }, t('tabs.general')),
        showCloseHint && dirty && h('p', { className: 'wpi-notice wpi-warning', role: 'status' }, t('beforeClosing')),
         preferencesError && h('p', { className: 'wpi-error', role: 'alert' }, t(preferencesError)),
        h('form', { id: `${id}-settings-form`, className: 'wpi-grid', onSubmit: saveSettings },
           h('div', { className: 'wpi-field' },
             h('label', { className: 'wpi-section-heading', htmlFor: `${id}-name` }, t('workspaceName')),
             h('input', { id: `${id}-name`, className: 'wpi-name-input', type: 'text', value: nameDraft ?? workspaceName,
               disabled: !canRename, readOnly: closingDisabled, onChange(event) { setNameDraft(event.target.value); setNameStatus(null); } }),
             nameDirty && !proposedName && h('p', { className: 'wpi-error' }, t('nameRequired')),
             nameStatus && h('p', { className: nameStatus === 'nameSaved' ? 'wpi-note' : 'wpi-error',
               role: nameStatus === 'nameSaved' ? 'status' : 'alert' }, t(nameStatus))),
           !base && !pending && h('div', { className: 'wpi-actions' },
            h(Button, { small: true, onClick() { generalPanelRef.current?.focus(); void editor.retry(); } }, t('retry'))),
          (review?.reason || error) && h('p', { className: 'wpi-error', role: 'alert' }, t(`error.${review?.reason ?? error}`)),
          review?.error && review.error !== review.reason && h('p', { className: 'wpi-error', role: 'alert' }, t(`error.${review.error}`)),
          pending && h('p', { className: 'wpi-note', role: 'status' }, t(pending)),
          feedback && h('p', { className: 'wpi-note', role: 'status' }, t(feedback)),
          review && (latest || !pending) && h('div', { className: 'wpi-notice wpi-replace' + (moved ? ' wpi-warning' : '') },
            latest && h('p', null, t(moved ? 'moved' : 'review')),
            !latest && !pending && h(Button, { small: true, onClick() { generalPanelRef.current?.focus(); void editor.check(); } }, t('check')),
            latest && !moved && h(Button, { small: true, onClick: accept }, t('accept'))),
          base && h('div', { className: latest ? 'wpi-fields wpi-compare' : 'wpi-fields' },
            h('div', { className: 'wpi-field' },
              h('label', { className: 'wpi-section-heading', htmlFor: `${id}-draft` }, t('instructions')),
              h('textarea', { id: `${id}-draft`, className: 'wpi-input', ref: inputRef, value: draft, readOnly: Boolean(pending || closingDisabled),
                spellCheck: false, onChange: (event) => editor.edit(event.target.value) })),
            latest && h('div', { className: 'wpi-field' },
              h('h3', { id: `${id}-latest`, className: 'wpi-latest-title', ref: latestRef, tabIndex: -1 }, t('latest')),
              latest.exists ? h('textarea', { className: 'wpi-input', 'aria-labelledby': `${id}-latest`,
                value: textareaText(latest.text), readOnly: true, spellCheck: false }) : null,
              (!latest.exists || blank(latest.text)) && h('p', { className: 'wpi-note' }, t(latest.exists ? 'latestEmpty' : 'latestMissing')))),
           h('div', { className: 'wpi-preferences' },
             h('div', { className: 'wpi-mode-row' },
               h('div', { className: 'wpi-mode-copy' },
                 h('label', { htmlFor: `${id}-mode` }, t('defaultMode')),
                 h('span', { id: `${id}-mode-note`, className: 'wpi-note' }, t('modeHint'))),
               h('div', { className: 'wpi-mode-control' },
                 h('select', { id: `${id}-mode`, className: 'wpi-mode-select', 'aria-describedby': `${id}-mode-note`,
                   disabled: !preferences || preferencesBusy || closingDisabled, value: permissionPreset ?? '',
                   onChange: (event) => editor.editPreference('permissionPreset', event.target.value || null) },
                   h('option', { value: '' }, t('inheritMode')),
                   ...PERMISSION_PRESETS.map((value) => h('option', { key: value, value }, t(`mode.${value}`)))),
                 h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
                   h('path', { d: 'm4.5 6.25 3.5 3.5 3.5-3.5', fill: 'none', stroke: 'currentColor',
                     strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' })))),
             !preferences && preferencesBusy && h('p', { className: 'wpi-note', role: 'status' }, t('prefsLoading')),
             !preferences && !preferencesBusy && h('div', { className: 'wpi-actions' },
               h(Button, { small: true, disabled: closingDisabled, onClick: () => void editor.retryPreferences() }, t('retry')))),
          ),
         h(SourcesSection, { workspaceId, canPreview: canPreviewSources, onOpen: openSource, opening,
           disabled: settingsSaving || pending === 'saving' || skillMutation, busy: sourcesBusy, onBusy: setSourcesBusy, t })),
         tab === 'memory' && h('div', { className: 'wpi-grid wpi-memory' },
            h('h3', { className: 'wpi-section-heading' }, t('tabs.memory')),
            showCloseHint && (dirty || entryDirty) && h('p', { className: 'wpi-notice wpi-warning', role: 'status' }, t(entryDirty ? 'memory.draftHint' : 'beforeClosing')),
            preferencesError && h('p', { className: 'wpi-error', role: 'alert' }, t(preferencesError)),
            h('div', { className: 'wpi-field' },
              h(SkillSwitch, { label: t('tabs.memory'), checked: memoryEnabled, describedBy: `${id}-memory-hint`,
                disabled: !memoryAvailable || preferencesBusy || closingDisabled || Boolean(memoryToggleHint),
                onChange: (value) => {
                  if (settingsBlocked() || (!value && (memory.hasDraft() || instructionIssue))) return;
                  if (!value) { memory.cancelDraft(); memory.cancelDelete(); }
                  editor.editPreference('memoryEnabled', value);
                } }),
              h('p', { id: `${id}-memory-hint`, className: 'wpi-note' }, t('memory.runtimeHint'), memoryToggleHint ? ` ${t(memoryToggleHint)}` : ''),
              memoryEnabled && entriesInactive && h('p', { className: 'wpi-note' }, t('memory.saveEnableFirst')),
              preferences?.memoryAvailable === false && h('p', { className: 'wpi-notice', role: 'status' }, t('memory.component')),
              h('p', { className: 'wpi-note wpi-hook-feedback', role: 'status' }, memoryChoiceChanged(state) ? t(memoryEnabled ? 'memory.enableDraft' : 'memory.disableDraft') : ''),
              !preferences && preferencesBusy && h('p', { className: 'wpi-note', role: 'status' }, t('prefsLoading')),
              !preferences && !preferencesBusy && h('div', { className: 'wpi-actions' },
                h(Button, { small: true, disabled: closingDisabled, onClick: () => void editor.retryPreferences() }, t('retry')))),
            h('div', { className: `wpi-field${memoryEnabled ? '' : ' wpi-memory-inactive'}`, inert: !memoryEnabled || undefined },
              h('div', { className: 'wpi-actions wpi-skills-heading' },
                h('label', { className: 'wpi-section-heading', htmlFor: `${id}-memory-instruction` }, t('memory.instruction')),
                h(Button, { small: true, disabled: !memoryEnabled || preferencesBusy || closingDisabled || memoryDefault === null || memoryInstruction == null,
                  onClick: () => { if (!memoryEnabled || settingsBlocked()) return; editor.editPreference('memoryInstruction', null); memoryInstructionRef.current?.focus(); } }, t('memory.restore'))),
              h('textarea', { id: `${id}-memory-instruction`, ref: memoryInstructionRef, className: 'wpi-input', value: memoryInstructionText,
                'aria-invalid': Boolean(instructionIssue), 'aria-describedby': instructionIssue ? `${id}-memory-instruction-error` : undefined,
                disabled: !memoryEnabled, readOnly: !memoryEnabled || preferencesBusy || Boolean(closingDisabled), spellCheck: false, dir: 'auto',
                onChange: (event) => { if (memoryEnabled && !settingsBlocked()) editor.editPreference('memoryInstruction', event.target.value); } }),
              instructionIssue && h('p', { id: `${id}-memory-instruction-error`, className: 'wpi-error', role: 'alert' }, t(instructionIssue)),
              state.compareMemoryInstruction && memoryInstructionChanged(state) && h('div', { className: 'wpi-field' },
                h('label', { htmlFor: `${id}-memory-instruction-current` }, t('memory.currentInstruction')),
                h('textarea', { id: `${id}-memory-instruction-current`, className: 'wpi-input', dir: 'auto', readOnly: true,
                  value: textareaText(preferences?.memoryInstruction ?? memoryDefault ?? '') }))),
            memoryAvailable && h(MemoryEntries, { state: memoryState, controller: memory, inactive: entriesInactive, disabled: entriesInactive || Boolean(closingDisabled),
              busyNow: settingsBlocked, visible: active === tab, onOpen: openMemoryEntry, opening, t, sectionRef: memoryEntriesRef })),
          tab === 'skills' && visitedSkills && h(SkillSection, { controller: skills, onOpen: openSkill, opening: opening || settingsSaving, visible: active === tab, renderFactorySlot, t }),
         tab === 'tools' && toolState?.workspaceId === workspaceId && h(ToolsSection, { state: toolState, controller: tools, t }),
          tab === 'hooks' && hookState && h(HookSection, { state: hookState, controller: hooks, isBlocked: settingsBlocked,
           disabled: closingDisabled, deleteTrigger: hookDeleteTrigger, onCancelDelete: hooks.cancelDelete, onOpen: openHook, opening, t }))),
       h('footer', { className: 'wpi-actions wpi-footer' },
         settingsSaving && h('span', { className: 'wpi-note wpi-save-status', role: 'status' }, t('savingSettings')),
         h(Button, { onClick: () => { if (memory.hasDraft()) closeSettings(); else editor.cancel(); }, disabled: closingDisabled }, t('cancel')),
         h(Button, { primary: true, type: 'submit', form: `${id}-settings-form`, disabled: saveDisabled }, t('save'))));
    }

    function Overlay({ editor, skills, workspaceHooks, memory, tools, navigation, useWorkspaces, useSessions, useWorkspaceAccess, renderFactorySlot, t }) {
      const state = useSyncExternalStore(editor.subscribe, editor.getSnapshot);
      useLayoutEffect(() => editor.attach(), [editor]);
      return state ? h(WorkspaceSettingsDialog, { state, editor, skills, hooks: workspaceHooks, memory, tools, navigation, useWorkspaces, useSessions, useWorkspaceAccess, renderFactorySlot, t }) : null;
    }

    return {
      inject: ['slots', 'locale', 'contextMenus'],
      apply(ctx) {
        const t = ctx.locale.bind(ID);
        const skills = createSkills();
        const hooks = createHooks(new URLSearchParams(window.location?.search ?? '').get('workspacesPlusHooksPreview') === '1');
        const memory = createMemory();
         const tools = createTools();
         ctx.effect(() => tools.close, `${ID}: tools lifetime`);
        const navigation = { sidebar: () => ctx.get('sidebarRight'), workspace: () => ctx.get('uiWorkspace'),
          rename: (workspaceId, title) => ctx.get('workspaces').rename(workspaceId, title),
          openDocument: openSkillDocument, openSkill: openWorkspaceSkill };
        const editor = createEditor((key) => ctx.contextMenus.notify(t(key), true), skills, hooks, memory, tools);
        ctx.effect(() => editor.dispose, `${ID}: editor lifetime`);
        ctx.effect(() => ctx.locale.register(ID, { en, ru }), `${ID}: dictionaries`);
        ctx.slots.inject(OVERLAY, () => ctx.slots.register({ name: OVERLAY, id: ID, locale: ID,
          // `hooks` and `keyedHooks` are reserved by the DSH slot renderer.
          inject: () => ({ editor, skills, workspaceHooks: hooks, memory, tools, navigation }) }, Overlay));
        ctx.slots.inject(MENU_ICON_SLOT, () => ctx.slots.register({ name: MENU_ICON_SLOT, key: SETTINGS_ICON }, SettingsIcon));
        ctx.effect(() => ctx.contextMenus.register({
          id: ID, target: 'workspace', order: 150,
          resolve: ({ workspaceId, displayTitle }) => {
            // Both stock triggers focus themselves before resolving and before the popup takes focus.
            const focused = document.activeElement;
            const opener = focused === document.body ? null : focused;
            return [{ id: 'edit', label: t('settings'), icon: { key: SETTINGS_ICON }, run: () => {
               if (opener?.closest?.('[data-sidebar-drawer]:not([data-sidebar-collapsed])')) ctx.get('layout')?.toggleSidebar?.();
               editor.open(workspaceId, displayTitle, opener);
             } }];
          },
        }), `${ID}: workspace context menu`);
      },
    };
  },
});
