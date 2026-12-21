/**
 * Local fork stub for @adonisplus/persona/persona_provider.
 *
 * adonisrc.ts lists this module as an application provider. The stub is a no-op:
 * the fanzines app only needs the social identity mixin, and the Google OAuth
 * placeholder configuration stays inert without a provider.
 * See FORK.md for the full list of fork changes.
 */
export default class PersonaProvider {
  constructor(app) {
    this.app = app
  }

  register() {}

  boot() {}

  ready() {}

  shutdown() {}
}
