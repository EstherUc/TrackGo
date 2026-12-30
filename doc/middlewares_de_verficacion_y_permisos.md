# Middleware de autorización y verificación

Se han implementado dos middleware para controlar el acceso a las rutas de TrackGo:

- **`authorizeRole`**: comprueba que el usuario tenga alguno de los roles permitidos para acceder a una ruta.
- **`requireVerification`**: comprueba que la cuenta del usuario esté verificada.

## 1. Middleware dinámico: `authorizeRole`

Para el middleware de roles se ha utilizado una función que recibe como parámetros los roles que se quieren permitir y devuelve el middleware correspondiente.

Por ejemplo:

```typescript
const adminOnly = authorizeRole("admin");
const carrierOnly = authorizeRole("carrier");
const adminOrCarrier = authorizeRole("admin", "carrier");
```

De esta manera, se puede configurar el mismo middleware para diferentes situaciones sin tener que crear una implementación distinta para cada combinación de roles.

### ¿Cuándo se ejecuta esta función?

Es importante distinguir entre la función exterior y el middleware que devuelve:

1. La función exterior (`authorizeRole`) se ejecuta cuando se registran las rutas, es decir, durante el arranque del servidor.
2. Esta función genera y devuelve un middleware configurado con los roles que se han indicado.
3. El middleware devuelto es el que Express ejecuta cada vez que llega una petición a la ruta correspondiente.

Por tanto, si se utiliza `authorizeRole("admin")` directamente en diez rutas, la función exterior se ejecutará diez veces durante el arranque y generará diez instancias del middleware.

Aunque esto supone crear varias instancias, el coste es mínimo y no afecta significativamente al rendimiento. Además, si varias rutas comparten los mismos permisos, se puede crear el middleware una sola vez y reutilizarlo:

```typescript
const adminOnly = authorizeRole("admin");

AuthRouter.get("/users", isAuthenticated, adminOnly, controller.getUsers);
AuthRouter.get("/reports", isAuthenticated, adminOnly, controller.getReports);
AuthRouter.get("/settings", isAuthenticated, adminOnly, controller.getSettings);
```

Así, la función exterior se ejecuta una sola vez y el middleware resultante se comparte entre las rutas.

## 2. Middleware de verificación: `requireVerification`

Este middleware comprueba que el usuario tenga la cuenta verificada antes de permitirle continuar.

A diferencia de `authorizeRole`, no necesita recibir parámetros, por lo que es un middleware normal, sin una función exterior que genere otra función.

Además, ambos middleware aprovechan los datos que ya obtiene `isAuthenticated` y almacena en `req.user`. Por tanto, no necesitan realizar nuevas consultas a la base de datos.

## 3. Orden de ejecución

Cuando una ruta requiere autenticación, un rol específico y una cuenta verificada, los middleware se ejecutan en este orden:

```typescript
AuthRouter.post(
    "/orders",
    isAuthenticated,
    authorizeRole("carrier"),
    requireVerification,
    orderController.create
);
```

1. **`isAuthenticated`**: comprueba el token y carga los datos de autenticación del usuario.
2. **`authorizeRole`**: comprueba que el usuario tenga el rol necesario.
3. **`requireVerification`**: comprueba que su cuenta esté verificada.
4. **Controlador**: si todas las comprobaciones son correctas, se ejecuta la lógica de la ruta.

Si alguna comprobación falla, se lanza un `HttpError` que será gestionado por el `errorHandler` centralizado.

## 4. Resumen

Este enfoque permite disponer de middleware reutilizables y configurables, mantener separadas las responsabilidades y evitar consultas innecesarias a la base de datos.