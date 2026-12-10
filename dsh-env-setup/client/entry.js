import { ENV_ENDPOINTS } from '../shared/contract.js';
import { copy } from './copy.js';
import { EnvironmentSection } from './EnvironmentSection.jsx';

export { EnvironmentSection };
export const inject = ['connection', 'locale', 'slots'];
const id = 'dsh-env-setup';

export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(id, copy), `${id}: copy`);
  const t = ctx.locale.bind(id);
  const call = async (op, payload, signal) => {
    const result = await ctx.connection.rpc.call('/api', ENV_ENDPOINTS[op], payload, signal);
    if (!result?.ok || typeof result.value?.ok !== 'boolean') throw new Error('Transport error');
    return result.value;
  };
  const resets = new Set();
  const onReset = fn => { resets.add(fn); return () => resets.delete(fn); };
  ctx.effect(() => {
    const generation = ctx.connection.generation;
    let previous = generation.getSnapshot();
    return generation.subscribe(() => {
      const current = generation.getSnapshot();
      const lostOrReplaced = previous !== undefined && previous !== current;
      previous = current;
      if (lostOrReplaced) for (const reset of resets) reset();
    });
  }, `${id}: connection lifetime`);
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id, order: 11, label: () => t('title'),
    inject: () => ({ call, t, locale: ctx.locale.getLocale().active, onReset }),
  }, EnvironmentSection));
}
