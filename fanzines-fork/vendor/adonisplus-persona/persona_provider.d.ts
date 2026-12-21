/** Local fork stub provider. See FORK.md. */
declare class PersonaProvider {
  constructor(app?: any)
  register(): void
  boot(): void
  ready(): void
  shutdown(): void
}

export default PersonaProvider
