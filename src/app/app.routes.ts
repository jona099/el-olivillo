import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';
import { Sesion } from './core/sesion';
import { avisarSiHayCambios } from './ui/transiciones';

const conSesion = () => !!inject(Sesion).usuario() || inject(Router).parseUrl('/entrar');
const sinSesion = () => !inject(Sesion).usuario() || inject(Router).parseUrl('/');
const editarLabor = () => import('./labores/editar-labor').then((m) => m.EditarLabor);
const editarTarea = () => import('./tareas/editar-tarea').then((m) => m.EditarTarea);
const fichaZona = () => import('./zonas/ficha-zona').then((m) => m.FichaZona);
const ficha = () => import('./fichas/ficha').then((m) => m.PantallaFicha);
const tratamiento = () => import('./cuaderno/tratamiento').then((m) => m.PantallaTratamiento);

export const routes: Routes = [
  {
    path: 'entrar',
    canActivate: [sinSesion],
    loadComponent: () => import('./acceso/acceso').then((m) => m.Acceso),
  },
  {
    path: '',
    canActivate: [conSesion],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./labores/labores').then((m) => m.Labores),
      },
      { path: 'labores/nueva', loadComponent: editarLabor, canDeactivate: [avisarSiHayCambios] },
      { path: 'labores/:id', loadComponent: editarLabor, canDeactivate: [avisarSiHayCambios] },
      { path: 'tareas', loadComponent: () => import('./tareas/tareas').then((m) => m.Tareas) },
      { path: 'tareas/nueva', loadComponent: editarTarea, canDeactivate: [avisarSiHayCambios] },
      { path: 'tareas/:id', loadComponent: editarTarea, canDeactivate: [avisarSiHayCambios] },
      { path: 'tiempo', loadComponent: () => import('./tiempo/tiempo').then((m) => m.Tiempo) },
      {
        path: 'tiempo/avisos',
        canDeactivate: [avisarSiHayCambios],
        loadComponent: () => import('./tiempo/avisos').then((m) => m.Avisos),
      },
      { path: 'plano', loadComponent: () => import('./plano/plano').then((m) => m.Plano) },
      {
        path: 'plano/contorno',
        loadComponent: () => import('./plano/contorno').then((m) => m.Contorno),
      },
      { path: 'zonas/nueva', loadComponent: fichaZona, canDeactivate: [avisarSiHayCambios] },
      { path: 'zonas/:id', loadComponent: fichaZona, canDeactivate: [avisarSiHayCambios] },
      { path: 'mas', loadComponent: () => import('./mas/mas').then((m) => m.Mas) },
      { path: 'agua', loadComponent: () => import('./agua/agua').then((m) => m.Agua) },
      { path: 'luz', loadComponent: () => import('./agua/luz').then((m) => m.Luz) },
      { path: 'cuentas', loadComponent: () => import('./cuentas/cuentas').then((m) => m.Cuentas) },
      { path: 'cosecha', loadComponent: () => import('./cuentas/cosecha').then((m) => m.Cosechas) },
      {
        path: 'lluvia',
        loadComponent: () => import('./cuentas/lluvia').then((m) => m.PantallaLluvia),
      },
      {
        path: 'inventario',
        loadComponent: () => import('./inventario/inventario').then((m) => m.Inventario),
      },
      {
        path: 'inventario/:id',
        loadComponent: () => import('./inventario/articulo').then((m) => m.PantallaArticulo),
      },
      {
        path: 'maquinas',
        loadComponent: () => import('./inventario/maquinas').then((m) => m.Maquinas),
      },
      {
        path: 'maquinas/:id',
        loadComponent: () => import('./inventario/maquinas').then((m) => m.PantallaMaquina),
      },
      {
        path: 'cuaderno',
        loadComponent: () => import('./cuaderno/cuaderno').then((m) => m.Cuaderno),
      },
      { path: 'cuaderno/nuevo', loadComponent: tratamiento, canDeactivate: [avisarSiHayCambios] },
      { path: 'cuaderno/:id', loadComponent: tratamiento, canDeactivate: [avisarSiHayCambios] },
      { path: 'poda', loadComponent: () => import('./poda/poda').then((m) => m.PantallaPoda) },
      {
        path: 'comparar',
        loadComponent: () => import('./informes/comparar').then((m) => m.Comparar),
      },
      {
        path: 'exportar',
        loadComponent: () => import('./informes/exportar').then((m) => m.Exportar),
      },
      {
        path: 'ajustes',
        loadComponent: ficha,
        data: { tipo: 'ajustes' },
        canDeactivate: [avisarSiHayCambios],
      },
      { path: 'ficha/:tipo', loadComponent: ficha, canDeactivate: [avisarSiHayCambios] },
      { path: 'ficha/:tipo/:id', loadComponent: ficha, canDeactivate: [avisarSiHayCambios] },
      { path: 'ayuda', loadComponent: () => import('./ayuda/ayuda').then((m) => m.Ayuda) },
      { path: 'cuenta', loadComponent: () => import('./cuenta/cuenta').then((m) => m.Cuenta) },
    ],
  },
  { path: '**', redirectTo: '' },
];
