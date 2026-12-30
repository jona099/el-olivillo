import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { SUPABASE } from './core/supabase';

const supabase = { auth: { onAuthStateChange: () => undefined } };

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), { provide: SUPABASE, useValue: supabase }],
    });
  });

  it('sin sesión lleva a la pantalla de entrar', async () => {
    const h = await RouterTestingHarness.create('/cuenta');
    expect(h.routeNativeElement?.textContent).toContain('Contraseña');
  });

  it('con usuario recordado abre las labores y avisa si no hay red', async () => {
    localStorage.setItem('olivillo-usuario', JSON.stringify({ id: 'u', email: 'a@b.c' }));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fixture = TestBed.createComponent(App);
    const h = await RouterTestingHarness.create('/');
    await fixture.whenStable();
    expect(h.routeNativeElement?.textContent).toContain('Labores');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin conexión');
  });
});
