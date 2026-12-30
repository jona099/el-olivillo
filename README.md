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

Las tablas están en `supabase/migrations/`; se aplican con `npx supabase@latest db push --remote`.

Para los scripts de alta, copia antes `.env.example` como `.env.local` y rellénalo.

Cada cambio en `main` se comprueba y se publica en GitHub Pages.
