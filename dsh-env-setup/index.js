import { registerEnvRoutes } from './host/connection.js';
import { createEnvStore } from './host/env-store.js';

export const inject = ['connection', 'profileContext'];

export function apply(ctx) {
  ctx.effect(() => registerEnvRoutes(ctx, createEnvStore({
    home: ctx.profileContext.home,
    launchEnvironment: ctx.get?.('launchEnvironment'),
  })), 'environment editor routes');
}
