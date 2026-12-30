# El Olivillo

PWA para gestionar una parcela rústica. Angular, Angular Material y Supabase.

El plan completo está en [docs/PLAN.md](docs/PLAN.md).

## Desarrollo

Requiere la versión de Node indicada en `.nvmrc`.

| Orden                                                        | Para qué                                                 |
| ------------------------------------------------------------ | -------------------------------------------------------- |
| `npm ci`                                                     | Instalar dependencias                                    |
| `npm start`                                                  | Abrir en http://localhost:4200                           |
| `npm test`                                                   | Pruebas                                                  |
| `npm run lint`                                               | Revisar el código                                        |
| `npm run build`                                              | Compilar para producción                                 |
| `npm run test:bd`                                            | Probar tablas y permisos en un Postgres en memoria       |
| `npm run build -- --base-href /el-olivillo/` y `npm run e2e` | Probar dos móviles con cortes de red (usa Edge o Chrome) |
| `npm run crear-usuario`                                      | Dar de alta un usuario en Supabase                       |
| `npm run crear-parcela`                                      | Crear la parcela y añadir a los usuarios                 |
| `npm run copia`                                              | Guardar datos y fotos en `privado/copias/`               |

Las tablas están en `supabase/migrations/`; se aplican con `npx supabase@latest db push --remote`.

Para los scripts de alta, copia antes `.env.example` como `.env.local` y rellénalo.

Cada cambio en `main` se comprueba y se publica en GitHub Pages.

## Avisos en el móvil

La función `supabase/functions/avisos` los envía. La base de datos la llama a las 8 y a las 20 h.
Necesita las claves `VAPID_PUBLICA` y `VAPID_PRIVADA` en los secretos de Supabase; la pública es
también la de `src/app/core/entorno.ts`. Si se cambian, hay que volver a activar los avisos en cada
móvil. Se publica con `npx supabase@latest functions deploy avisos --remote --use-api`.
