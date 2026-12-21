# React Performance Optimization Checklist

When a React interface feels sluggish during typing or scrolling, profile before optimizing and focus on rendering bottlenecks:

- **Colocate state**: Keep fast-changing input state inside smaller leaf components instead of the root provider so unrelated siblings do not re-render.
- **Virtualize long lists**: Render only visible rows in tables or search feeds instead of mounting thousands of DOM nodes.
- **Defer non-urgent updates**: Use `useDeferredValue` or `startTransition` for heavy filtering while keeping keyboard input responsive.
- **Stabilize props and callbacks**: Memoize expensive derived computations with `useMemo`, and avoid recreating inline object literals passed to memoized children.
- **Code-split heavy routes**: Lazy-load charts, rich editors, and modals so initial bundle parsing stays fast.

Tags: #react #performance #frontend
