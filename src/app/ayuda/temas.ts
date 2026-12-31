export interface Tema {
  id: string;
  icono: string;
  titulo: string;
  /** Pantallas a las que corresponde. */
  ruta?: RegExp;
  /** Consejo que sale la primera vez que se abre la pantalla. */
  pista?: string;
  pasos: string[];
  /** Pantalla a la que lleva el botón del panel de ayuda. */
  ir?: { ruta: string; texto: string };
}

/** Toda la ayuda de la app. El orden es el del panel; en cada dirección vale el primero que encaje. */
export const TEMAS: { nombre: string; temas: Tema[] }[] = [
  {
    nombre: 'El día a día',
    temas: [
      {
        id: 'apuntar',
        icono: 'labores',
        titulo: 'Apuntar una labor',
        ruta: /^\/labores\//,
        pasos: [
          'Toca el dibujo de lo que has hecho: riego, abono, tractor…',
          'La fecha ya es la de hoy. Si fue otro día, cámbiala.',
          'Elige la zona, o deja «Toda la finca».',
          'Horas, coste, nota y fotos son opcionales. Pulsa «Guardar» y listo.',
        ],
        ir: { ruta: '/labores/nueva', texto: 'Apuntar una' },
      },
      {
        id: 'labores',
        icono: 'cuaderno',
        titulo: 'El diario de labores',
        ruta: /^\/($|\?)/,
        pista:
          'Este es el diario de la finca. Al terminar algo, pulsa «Apuntar»: con el tipo y la fecha ya vale.',
        pasos: [
          'Arriba tienes el resumen de hoy: tareas, tiempo y precio de la luz. Toca cada uno para abrirlo.',
          'Debajo están las labores, de la última a la primera.',
          'Toca una para verla, cambiarla, añadirle fotos o borrarla.',
        ],
        ir: { ruta: '/', texto: 'Ver el diario' },
      },
      {
        id: 'tarea',
        icono: 'repetir',
        titulo: 'Crear una tarea que se repite',
        ruta: /^\/tareas\//,
        pasos: [
          'Escribe qué hay que hacer y para cuándo.',
          'Activa «Se repite» y pon cada cuánto: 3 meses, 15 días…',
          'Al completarla, la siguiente se crea sola.',
          'Si eliges una labor en «Al completarla, apuntar», también queda en el diario.',
        ],
        ir: { ruta: '/tareas/nueva', texto: 'Crear una' },
      },
      {
        id: 'tareas',
        icono: 'tareas',
        titulo: 'Completar tareas',
        ruta: /^\/tareas/,
        pista:
          'Toca el círculo de la izquierda cuando termines una tarea. Si te equivocas, pulsa «Deshacer».',
        pasos: [
          'Las atrasadas salen primero; después las de hoy y las siguientes.',
          'Toca el círculo para marcarla como hecha y el nombre para abrirla.',
          'Lo que marques tú le aparece también a la otra persona.',
        ],
        ir: { ruta: '/tareas', texto: 'Ver las tareas' },
      },
    ],
  },
  {
    nombre: 'La finca',
    temas: [
      {
        id: 'contorno',
        icono: 'forma',
        titulo: 'Poner el contorno de la finca',
        ruta: /^\/plano\/contorno/,
        pasos: [
          'Escribe la referencia catastral: está en el recibo del IBI y en la web del Catastro.',
          'Si la valla no coincide con el Catastro, pulsa «Ajustar perímetro» y arrastra las esquinas.',
        ],
        ir: { ruta: '/plano/contorno', texto: 'Ir al contorno' },
      },
      {
        id: 'zona',
        icono: 'planta',
        titulo: 'Los datos de una zona',
        ruta: /^\/zonas/,
        pasos: [
          'Pon el cultivo y el número de árboles: sirven para calcular los kilos por árbol.',
          'Desde aquí puedes apuntar una labor o crear una tarea para esta zona.',
          'Para cambiar su forma en el plano, usa el botón de arriba.',
        ],
      },
      {
        id: 'plano',
        icono: 'plano',
        titulo: 'Dibujar zonas en el plano',
        ruta: /^\/plano/,
        pista:
          'Toca una zona para ver su historial. Con el botón redondo del mapa ves dónde estás tú.',
        pasos: [
          'Pulsa «Añadir zona» y ve tocando sus esquinas sobre la foto.',
          'Para terminar, vuelve a tocar la primera esquina.',
          'Arrastra las esquinas para ajustarla, guarda la forma y ponle nombre.',
        ],
        ir: { ruta: '/plano', texto: 'Abrir el plano' },
      },
      {
        id: 'avisos',
        icono: 'aviso',
        titulo: 'Recibir avisos en el móvil',
        ruta: /^\/tiempo\/avisos/,
        pasos: [
          'Pulsa «Activar avisos» y da permiso cuando el móvil lo pregunte.',
          'Pon a partir de cuándo quieres que avise de heladas, lluvia y viento.',
          'Llegan sobre las 8 de la mañana y las 8 de la tarde. Cada móvil se activa por separado.',
        ],
        ir: { ruta: '/tiempo/avisos', texto: 'Configurar avisos' },
      },
      {
        id: 'tiempo',
        icono: 'sol-nubes',
        titulo: 'El tiempo en la finca',
        ruta: /^\/tiempo/,
        pista: 'Toca un día para verlo hora a hora.',
        pasos: [
          'La previsión es para el punto exacto de tu parcela, no para el pueblo.',
          'Arriba salen las alertas de helada, lluvia o viento de los próximos días.',
          'Sin cobertura verás la última que se descargó.',
        ],
        ir: { ruta: '/tiempo', texto: 'Ver el tiempo' },
      },
    ],
  },
  {
    nombre: 'Agua y luz',
    temas: [
      {
        id: 'riego',
        icono: 'programar',
        titulo: 'Programar el riego',
        ruta: /^\/ficha\/riego/,
        pasos: [
          'Elige la zona, los días de la semana y a qué hora empieza y acaba.',
          'Verás cuánto costará cada riego según el precio de la luz.',
          'La app no enciende la bomba: solo te lo recuerda y te ayuda a apuntarlo.',
        ],
        ir: { ruta: '/ficha/riego', texto: 'Programar uno' },
      },
      {
        id: 'agua',
        icono: 'pozo',
        titulo: 'Medir el pozo y el contador',
        ruta: /^\/(agua|ficha\/(pozo|contador))/,
        pista:
          'Aquí están los riegos, el nivel del pozo y el contador. Cambia de uno a otro arriba.',
        pasos: [
          'Pozo: cuenta los anillos de cemento que se ven por encima del agua. Cuantos más, menos agua queda.',
          'Contador: apunta el número que marca. La app resta y te dice lo gastado.',
          'Con una medida cada dos o tres semanas basta para ver cómo evoluciona.',
        ],
        ir: { ruta: '/agua', texto: 'Ir a Agua' },
      },
      {
        id: 'luz',
        icono: 'luz',
        titulo: 'Regar cuando la luz es barata',
        ruta: /^\/luz/,
        pista: 'Elige cuántas horas vas a regar y verás a qué hora te sale mejor.',
        pasos: [
          'Las barras verdes son las horas baratas y las rojizas, las caras.',
          'Los precios de mañana salen cada día sobre las 20:15.',
          'Son los de la tarifa PVPC, sin la potencia ni los impuestos.',
        ],
        ir: { ruta: '/luz', texto: 'Ver los precios' },
      },
      {
        id: 'lluvia',
        icono: 'lluvia',
        titulo: 'Apuntar la lluvia',
        ruta: /^\/(lluvia|ficha\/lluvia)/,
        pista:
          'Los días sin apuntar llevan una estimación. Si tienes pluviómetro, toca el día y corrígelo.',
        pasos: [
          'Un milímetro es un litro por metro cuadrado.',
          'Lo que apuntes tú siempre manda sobre la estimación.',
        ],
        ir: { ruta: '/lluvia', texto: 'Ver la lluvia' },
      },
    ],
  },
  {
    nombre: 'Cultivo y dinero',
    temas: [
      {
        id: 'cosecha',
        icono: 'cosecha',
        titulo: 'Apuntar la cosecha',
        ruta: /^\/(cosecha|ficha\/cosecha)/,
        pista: 'Apunta los kilos de cada zona y podrás comparar unos años con otros.',
        pasos: [
          'Haz un apunte por cada entrega o cada día de recogida.',
          'Si pones lo cobrado, se suma solo en Cuentas.',
          'Si es aceituna, puedes añadir el rendimiento.',
        ],
        ir: { ruta: '/cosecha', texto: 'Ir a Cosecha' },
      },
      {
        id: 'cuentas',
        icono: 'cuentas',
        titulo: 'Llevar las cuentas',
        ruta: /^\/(cuentas|ficha\/movimiento)/,
        pista:
          'El coste de las labores y lo cobrado por la cosecha ya están sumados: no los repitas.',
        pasos: [
          'Pulsa «Gasto o ingreso» para lo que no sale de una labor: gasoil, seguros, subvenciones…',
          'Cambia de campaña con las flechas de arriba.',
          'Puedes ver en qué se gasta por categoría o por zona.',
        ],
        ir: { ruta: '/cuentas', texto: 'Ir a Cuentas' },
      },
      {
        id: 'cuaderno',
        icono: 'cuaderno',
        titulo: 'Rellenar el cuaderno de campo',
        ruta: /^\/cuaderno/,
        pista:
          'Un tratamiento confirmado ya no se puede cambiar, solo rectificar. Si te falta algún dato, guárdalo sin confirmar.',
        pasos: [
          'Si el producto está en el inventario, su registro y su plazo se rellenan solos.',
          'Al confirmar se descuenta del inventario y empieza a contar el plazo de seguridad.',
          'Mientras dura el plazo, verás un aviso de que no recojas en esa zona.',
          'Sácalo en Excel o PDF cuando te lo pidan.',
        ],
        ir: { ruta: '/cuaderno', texto: 'Ir al cuaderno' },
      },
      {
        id: 'poda',
        icono: 'poda',
        titulo: 'El calendario de poda',
        ruta: /^\/(poda|ficha\/poda)/,
        pista: 'Los meses en oliva son la época buena. El que lleva un borde es el de ahora.',
        pasos: [
          'Pulsa «Añadir propuestas» para empezar con lo que toca en cada zona.',
          'Cambia los meses según tu experiencia: son orientativos.',
          'Con «Crear tarea» te lo recordará cuando llegue el momento.',
        ],
        ir: { ruta: '/poda', texto: 'Ver la poda' },
      },
      {
        id: 'inventario',
        icono: 'inventario',
        titulo: 'Saber qué queda en la caseta',
        ruta: /^\/(inventario|ficha\/(articulo|stock))/,
        pista: 'Pon un mínimo a cada producto y te avisará cuando quede poco.',
        pasos: [
          'Crea el artículo con la cantidad que hay ahora.',
          'Usa «Sacar» y «Meter» cada vez que gastes o compres.',
          'Los fitosanitarios del cuaderno se descuentan solos.',
        ],
        ir: { ruta: '/inventario', texto: 'Ir al inventario' },
      },
      {
        id: 'maquinas',
        icono: 'tractor',
        titulo: 'Mantener las máquinas al día',
        ruta: /^\/(maquinas|ficha\/(maquina|mantenimiento))/,
        pista: 'Elige la máquina al apuntar una labor y sus horas se suman solas.',
        pasos: [
          'Crea la máquina con las horas que lleva ahora.',
          'Añade sus mantenimientos: cada cuántos meses, cada cuántas horas o las dos cosas.',
          'Cuando lo hagas, pulsa «Hecho hoy» y vuelve a contar.',
        ],
        ir: { ruta: '/maquinas', texto: 'Ver las máquinas' },
      },
      {
        id: 'datos',
        icono: 'exportar',
        titulo: 'Comparar años y sacar los datos',
        ruta: /^\/(comparar|exportar|ajustes)/,
        pasos: [
          'En «Comparar campañas» ves juntas la cosecha, el agua, la lluvia y las cuentas de tres años.',
          'En «Exportar» sacas cualquier listado en Excel o PDF.',
          'En «Ajustes de la finca» pones el consumo de la bomba, el aviso del pozo y el mes en que empieza la campaña.',
        ],
        ir: { ruta: '/exportar', texto: 'Exportar' },
      },
    ],
  },
  {
    nombre: 'La aplicación',
    temas: [
      {
        id: 'cobertura',
        icono: 'sin-red',
        titulo: 'Usarla sin cobertura',
        pasos: [
          'Funciona igual: todo se guarda en el móvil y se sube solo al volver la cobertura.',
          'Debajo del nombre, arriba, pone si estás «Al día» o cuántos cambios faltan por subir.',
          'No cierres la sesión con cambios sin subir: se perderían. La app te avisa antes.',
        ],
      },
      {
        id: 'juntos',
        icono: 'socios',
        titulo: 'Compartirla entre dos personas',
        pasos: [
          'Cada una entra con su email y las dos veis lo mismo.',
          'Si cambiáis lo mismo a la vez, se queda el último cambio.',
          'En cada labor pone quién la apuntó.',
        ],
      },
      {
        id: 'instalar',
        icono: 'instalar',
        titulo: 'Ponerla en la pantalla del móvil',
        pasos: [
          'Abre la web en Chrome y toca los tres puntos de arriba a la derecha.',
          'Elige «Instalar aplicación» o «Añadir a pantalla de inicio».',
          'Se abrirá como una aplicación normal y podrá mandarte avisos.',
        ],
      },
      {
        id: 'cuenta',
        icono: 'cuenta',
        titulo: 'Mi cuenta, contraseña y versiones',
        ruta: /^\/cuenta/,
        pasos: [
          'Toca tu inicial, arriba a la derecha, para abrir tu cuenta.',
          'Ahí cambias la contraseña, sincronizas a mano y cierras la sesión.',
          'Cuando haya una versión nueva saldrá una ventana para recargar. No se pierde nada de lo guardado.',
        ],
        ir: { ruta: '/cuenta', texto: 'Abrir mi cuenta' },
      },
    ],
  },
];

const TODOS = TEMAS.flatMap((g) => g.temas);

export function temaDe(url: string): Tema | undefined {
  return TODOS.find((t) => t.ruta?.test(url));
}

/** Los que contienen todas las palabras, sin fijarse en tildes ni mayúsculas. */
export function buscarTemas(texto: string): { nombre: string; temas: Tema[] }[] {
  const palabras = llano(texto).split(/\s+/).filter(Boolean);
  if (!palabras.length) return TEMAS;
  return TEMAS.map((g) => ({
    ...g,
    temas: g.temas.filter((t) => {
      const todo = llano([t.titulo, t.pista, ...t.pasos].join(' '));
      return palabras.every((p) => todo.includes(p));
    }),
  })).filter((g) => g.temas.length);
}

const llano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
