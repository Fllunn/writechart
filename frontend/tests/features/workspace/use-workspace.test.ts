import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useWorkspace } from "@/features/workspace/use-workspace";

test("развёртывание открывает вкладку схемы, showCode сворачивает и открывает код", () => {
  const { result } = renderHook(useWorkspace);
  expect(result.current).toMatchObject({ tab: "code", expanded: false });
  act(() => result.current.toggleExpanded());
  expect(result.current).toMatchObject({ tab: "chart", expanded: true });
  act(() => result.current.showCode());
  expect(result.current).toMatchObject({ tab: "code", expanded: false });
});
