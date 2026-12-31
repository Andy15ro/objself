import { redirectToSignIn } from '@netlify/access'

export default function login(request, context) {
  if (!context.user) return redirectToSignIn({redirectPath:'/'})
  return new Response(null, {status:303,headers:{Location:'/', 'Cache-Control':'private, no-store'}})
}
export const config={path:'/login'}
