export function isFileDrag(event: DragEvent): boolean {
  return Boolean(event.dataTransfer?.types.includes('Files'))
}

export function isLeavingElement(event: DragEvent): boolean {
  const target = event.currentTarget as Element | null
  return !(target && event.relatedTarget instanceof Node && target.contains(event.relatedTarget))
}
