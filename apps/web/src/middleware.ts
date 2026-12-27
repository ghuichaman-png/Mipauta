import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isPublicPath, supabaseEnvProblems } from '@/lib/authLinks';

export async function middleware(request: NextRequest) {
  // El layout del panel necesita la ruta para validar permisos por rol.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', request.nextUrl.pathname);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const problems = supabaseEnvProblems(url, anonKey);
  if (problems.length > 0 || !url || !anonKey) {
    // Solo nombres de variables, nunca valores. NEXT_PUBLIC_* se fijan al compilar: corregir y redesplegar.
    return new NextResponse(`Configuración del servidor con errores: ${problems.join('; ')}.`, {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet: { name: string; value: string; options: CookieOptions }[]) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Refresca la sesión (no usar getSession: no valida el token).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLogin = request.nextUrl.pathname === '/login';
  if (!user && !isPublicPath(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  if (user && isLogin) {
    return NextResponse.redirect(new URL('/', request.url));
  }
  return response;
}

export const config = {
  // tecnica/: página estática del modo cámara, sin sesión.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|tecnica/).*)'],
};
