import { momento, saludo } from './momento';

// Hora de la península, que es la que usan los móviles de la finca.
const a = (mes: number, hora: number, minuto = 0) => new Date(2026, mes - 1, 21, hora, minuto);

describe('momento', () => {
  it('cambia con la luz de cada época', () => {
    expect(momento(a(6, 13))).toBe('dia');
    expect(momento(a(12, 13))).toBe('dia');
    expect(momento(a(6, 2))).toBe('noche');
    expect(momento(a(12, 23))).toBe('noche');
    // Ocho de la tarde: de día en junio y noche cerrada en diciembre.
    if (a(6, 12).getTimezoneOffset() === -120) {
      expect(momento(a(6, 20))).toBe('dia');
      expect(momento(a(12, 20))).toBe('noche');
      expect(momento(a(12, 8, 40))).toBe('amanecer');
      expect(momento(a(12, 17, 40))).toBe('atardecer');
    }
  });

  it('saluda según la hora', () => {
    expect([3, 6, 13, 14, 20, 21].map(saludo)).toEqual([
      'Buenas noches',
      'Buenos días',
      'Buenos días',
      'Buenas tardes',
      'Buenas tardes',
      'Buenas noches',
    ]);
  });
});
