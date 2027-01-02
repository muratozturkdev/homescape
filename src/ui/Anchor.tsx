import { registerLabel } from '@/scene/labels'

/** Container whose position LabelProjector writes every frame */
export function Anchor({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div
      ref={(el) => {
        registerLabel(id, el)
        return () => registerLabel(id, null)
      }}
      className="absolute left-0 top-0 will-change-transform"
      style={{ transform: 'translate3d(-9999px, -9999px, 0)' }}
    >
      {children}
    </div>
  )
}
