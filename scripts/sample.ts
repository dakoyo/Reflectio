import { pack } from './course'
await pack('samples/information/', 'public/information.zip')
await pack('content/courses/fe/', 'public/fe.zip')
await pack('samples/genui-flow/', 'public/genui-flow.zip')
await pack('samples/genui-scenes/', 'public/genui-scenes.zip')
await pack('samples/genui-react/', 'public/genui-react.zip')
