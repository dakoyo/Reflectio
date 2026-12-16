import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  BoxGeometry,
  SphereGeometry,
  AmbientLight,
  DirectionalLight,
  EdgesGeometry,
  LineSegments,
  LineBasicMaterial,
  Raycaster,
  Vector2,
} from 'three'
import type { Solids } from './scene'

export type Renderer = ReturnType<typeof createRenderer>
export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setSize(936, 720, false)
  const scene = new Scene()
  const camera = new OrthographicCamera(-130, 130, 100, -100, 1, 1500)
  const sun = new DirectionalLight(0xffffff, 2.1)
  sun.position.set(4, 8, 5)
  scene.add(new AmbientLight(0xffffff, 1.55), sun)
  const sphere = new SphereGeometry(0.5, 32, 20)
  const box = new BoxGeometry()
  const edges = new EdgesGeometry(box)
  const items: (Mesh | LineSegments)[] = []
  const pointer = new Vector2()
  const ray = new Raycaster()
  // A bounding outline keeps the original material and color visible.
  const outline = new LineSegments(
    edges,
    new LineBasicMaterial({ color: 0xe07732, depthTest: false }),
  )
  outline.visible = false
  outline.renderOrder = 1
  scene.add(outline)
  return {
    pick(x: number, y: number) {
      ray.setFromCamera(pointer.set(x * 2 - 1, 1 - y * 2), camera)
      const [hit] = ray.intersectObjects(
        items.filter((item) => item?.visible),
        false,
      )
      return hit ? items.indexOf(hit.object as Mesh | LineSegments) : -1
    },
    draw(
      objects: Solids,
      yaw: number,
      pitch: number,
      zoom: number,
      selectedIndex: number,
    ) {
      const theta = (yaw * Math.PI) / 180,
        phi = (pitch * Math.PI) / 180
      camera.position.setFromSphericalCoords(600, Math.PI / 2 - phi, theta)
      camera.lookAt(0, 0, 0)
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      objects.forEach((o, i) => {
        if (!o) {
          if (items[i]) items[i].visible = false
          return
        }
        if (!items[i]) {
          const mesh =
            o.wireframe && o.kind === 'box'
              ? new LineSegments(edges, new LineBasicMaterial())
              : new Mesh(
                  o.kind === 'box' ? box : sphere,
                  o.wireframe
                    ? new MeshBasicMaterial({ wireframe: true })
                    : new MeshStandardMaterial({ roughness: 0.65 }),
                )
          items[i] = mesh
          scene.add(mesh)
        }
        const item = items[i]
        item.visible = true
        item.position.fromArray(o.position)
        item.scale.fromArray(o.size)
        const material = item.material
        if (
          !Array.isArray(material) &&
          (material instanceof MeshBasicMaterial ||
            material instanceof MeshStandardMaterial ||
            material instanceof LineBasicMaterial)
        )
          material.color.set(o.color)
      })
      const selected = items[selectedIndex]
      outline.visible = Boolean(selected?.visible)
      if (outline.visible) {
        outline.position.copy(selected.position)
        outline.scale.copy(selected.scale).multiplyScalar(1.04)
      }
      renderer.render(scene, camera)
    },
    dispose() {
      for (const item of items) {
        if (item && !Array.isArray(item.material)) item.material.dispose()
      }
      box.dispose()
      sphere.dispose()
      outline.material.dispose()
      edges.dispose()
      renderer.dispose()
    },
  }
}
