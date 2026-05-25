# Gous People Analytics MVP

Portal MVP de People Analytics para clientes Gous, construido en React + Vite.

## Stack

- React 19
- Vite
- Supabase JS

## Desarrollo local

```bash
npm install
npm run dev
```

## Variables de entorno

Duplica `.env.example` a `.env.local` y completa:

```bash
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

## Build

```bash
npm run build
```

## Despliegue previsto

- GitHub: repositorio nuevo para este proyecto
- Vercel: frontend React/Vite
- Supabase: persistencia de usuarios, empresas, permisos y autenticacion

## Credenciales demo actuales

- Admin global: `matias.gonzalez@gous.cl` / `GOUS-ADMIN-2026`
- Admin interno: `admin@gous.cl` / `GOUS-ADMIN-2026`
- Central: `central@gous.cl` / `GOUS-CENTRAL-2026`

## Siguiente robustecimiento recomendado

1. Migrar usuarios/tenants desde `localStorage` a Supabase.
2. Reemplazar contrasenas demo por auth real.
3. Agregar RLS por tenant y roles.
