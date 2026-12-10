import { createEnvStore } from '../../host/env-store.js';

const [home, value] = process.argv.slice(2);
const store = createEnvStore({ home });
const { revision } = await store.list();
process.once('message', async () => {
  let result;
  try {
    result = { changed: (await store.save({ revision, changes: [{ key: 'TOKEN', value }] })).changed };
  } catch (error) {
    result = { code: error.code };
  }
  process.send(result, () => process.disconnect());
});
process.send('ready');
