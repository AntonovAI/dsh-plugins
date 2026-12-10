const en = {
  title: 'Environment', add: 'Add', remove: 'Remove new row', save: 'Save', saving: 'Saving…',
  deleteVariable: 'Delete variable', undoDelete: 'Undo', pendingRemoval: 'Will be deleted on save',
  key: 'Key', value: 'Value', show: 'Show value', hide: 'Hide value',
  empty: 'No environment variables in the Home file.', loading: 'Reading environment…',
  unknown: 'Unknown', age: 'Age in days', updated: 'Last changed in this editor',
  restart: 'Restart DSH to apply the changes.',
  launchLoaded: 'Loaded from the home .env', launchProcess: 'Overridden by the launch environment',
  launchProject: 'Overridden by .env in the launch directory', launchRestart: 'Restart required',
  hiddenMultilineDraft: 'Multiline draft hidden. Use Show value to edit it.',
  readOnly: 'This key cannot be edited in the editor.',
  reload: 'Read again', reloadWarning: 'Reading again discards unsaved edits.', cancel: 'Cancel',
  unreadable: 'Could not read the environment file.',
  'invalid-key': 'Enter a valid environment variable name.', 'duplicate-key': 'This key is duplicated.',
  'invalid-value': 'This value cannot be saved without changes to its contents.',
  'unsafe-file': 'This environment file cannot be edited safely.', 'write-failed': 'Could not write the environment file.',
  busy: 'The environment file is busy.', 'not-found': 'The variable was not found.',
  conflict: 'The file changed. Read it again before saving.',
  'reveal-failed': 'Could not show the value.', 'save-unconfirmed': 'Could not confirm the save.',
  'connection-reset': 'The connection changed. Read the environment again.',
  'invalid-request': 'The request could not be completed.',
};
const ru = {
  title: 'Окружение', add: 'Добавить', remove: 'Убрать новую строку', save: 'Сохранить', saving: 'Сохранение…',
  deleteVariable: 'Удалить переменную', undoDelete: 'Отменить', pendingRemoval: 'Будет удалена при сохранении',
  key: 'Ключ', value: 'Значение', show: 'Показать значение', hide: 'Скрыть значение',
  empty: 'В домашнем файле нет переменных окружения.', loading: 'Чтение окружения…',
  unknown: 'Неизвестно', age: 'Возраст в днях', updated: 'Последнее изменение в редакторе',
  restart: 'Перезапустите DSH, чтобы применить изменения',
  launchLoaded: 'Загружено из домашнего .env', launchProcess: 'Перекрыто окружением запуска',
  launchProject: 'Перекрыто .env каталога запуска', launchRestart: 'Требуется перезапуск',
  hiddenMultilineDraft: 'Многострочный черновик скрыт. Чтобы изменить его, нажмите «Показать значение».',
  readOnly: 'Этот ключ нельзя изменить в редакторе.',
  reload: 'Перечитать', reloadWarning: 'При перечитывании несохранённые правки будут сброшены.', cancel: 'Отмена',
  unreadable: 'Не удалось прочитать файл окружения.',
  'invalid-key': 'Укажите допустимое имя переменной окружения.', 'duplicate-key': 'Этот ключ повторяется.',
  'invalid-value': 'Это значение нельзя сохранить без изменений его содержимого.',
  'unsafe-file': 'Этот файл окружения нельзя изменить безопасно.', 'write-failed': 'Не удалось записать файл окружения.',
  busy: 'Файл окружения занят.', 'not-found': 'Переменная не найдена.',
  conflict: 'Файл изменился. Перечитайте его перед сохранением.',
  'reveal-failed': 'Не удалось показать значение.', 'save-unconfirmed': 'Не удалось подтвердить сохранение',
  'connection-reset': 'Подключение изменилось. Перечитайте окружение.',
  'invalid-request': 'Не удалось выполнить запрос.',
};

// The locale service expects both baseline dictionaries. Unsupported locales
// use English copy but still format dates in the active interface locale.
export const copy = { en, ru, zh: en };
export const errorKey = code => Object.hasOwn(en, code) ? code : 'invalid-request';
