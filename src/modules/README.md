# Module architecture

Every business module in Qaryati follows one dependency direction:

```text
Routes -> Controller -> Service -> Repository -> Sequelize Model / PostgreSQL
```

## Layer responsibilities

- **Routes** define endpoint paths and attach validation or other middleware. They do not contain business logic or query Sequelize.
- **Controllers** translate HTTP input into service calls and use the shared response helper. They stay small and do not query models.
- **Services** contain business rules, coordinate transactions, and throw application errors with module-specific codes.
- **Repositories** contain Sequelize queries and persistence operations. They do not know about HTTP requests or responses.
- **Models** define persistence structure and associations only.

Modules may use shared errors, validation middleware, response helpers, and utilities. A module must not import the private controller, service, repository, or model files of another module. Cross-module collaboration must go through the other module's public `index.js` interface.

Suggested module layout:

```text
modules/<module-name>/
  <module-name>.model.js
  <module-name>.repository.js
  <module-name>.service.js
  <module-name>.controller.js
  <module-name>.validation.js
  <module-name>.routes.js
  index.js
```

Successful controllers use `sendSuccess(res, data, { statusCode, meta })`. Failures are passed to the global error middleware by `asyncHandler`; services throw `AppError` subclasses rather than constructing HTTP responses.

