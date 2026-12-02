export function storyViewport(width: number, height: number) {
  return {
    parameters: {
      viewport: {
        options: {
          fixed: {
            name: `${width} × ${height}`,
            styles: { width: `${width}px`, height: `${height}px` },
          },
        },
      },
    },
    globals: { viewport: { value: "fixed" } },
  }
}
