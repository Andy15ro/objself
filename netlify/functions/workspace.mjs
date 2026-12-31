import { getStore } from '@netlify/blobs'
import { workspaceAPI } from '../../server/workspace.mjs'

export default async function workspace(request,context) {
  return workspaceAPI(request, context.user?.id, () =>
    getStore({name:'objself-v1',consistency:'strong'}))
}
export const config={path:'/api/workspace'}
