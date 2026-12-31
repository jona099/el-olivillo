import { routes } from '../app.routes';
import { ICONOS } from '../core/iconos';
import { TEMAS, buscarTemas, temaDe } from './temas';

const todos = TEMAS.flatMap((g) => g.temas);

describe('ayuda', () => {
  it('cada pantalla tiene su tema', () => {
    for (const url of ['/', '/tareas', '/plano', '/tiempo', '/agua?ver=pozo', '/luz', '/cuenta'])
      expect(temaDe(url), url).toBeDefined();
  });

  it('todos los temas tienen dibujo y llevan a una pantalla que existe', () => {
    const rutas = routes
      .flatMap((r) => r.children ?? [r])
      .filter((r) => r.path !== '**')
      .map((r) => new RegExp(`^/${(r.path ?? '').replace(/:\w+/g, '[^/]+')}$`));
    for (const t of todos) {
      expect(Object.keys(ICONOS), t.titulo).toContain(t.icono);
      if (t.ir)
        expect(
          rutas.some((r) => r.test(t.ir!.ruta)),
          t.ir.ruta,
        ).toBe(true);
    }
    expect(new Set(todos.map((t) => t.id)).size).toBe(todos.length);
  });

  it('busca sin fijarse en tildes ni mayúsculas', () => {
    const titulos = buscarTemas('CONTRASENA').flatMap((g) => g.temas.map((t) => t.titulo));
    expect(titulos).toContain('Mi cuenta, contraseña y versiones');
    expect(buscarTemas('zzz')).toEqual([]);
  });
});
