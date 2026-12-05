// Выбор размещения веток `if`: какая идёт вниз и с какой стороны боковая (design, «Раскладка if»).
// Маршруты переходов известны только после построения всей схемы, поэтому варианты перебираются
// перестройкой всей программы или подпрограммы.
import type { IfStep, Step } from "../structure.ts";
import { otherBranch, type Branch, type IfPlacement } from "./branch.ts";
import type { Box } from "./box.ts";
import type { Checkpoint, LayoutContext } from "./context.ts";
import { hitsShape, intersectionCount, turnCount } from "./crossings.ts";
import { allSteps, type IfPlacements } from "./steps.ts";

/** Выбранные размещения и наблюдения последней построенной раскладки. */
export class IfPlacementState {
  readonly #chosen = new Map<IfStep, IfPlacement>();
  /** Ветка, которая продолжает путь, когда другая обрывается переходом. */
  readonly #preferredDown = new Map<IfStep, Branch>();
  /** Обрывающаяся ветка — голый continue: его линия идёт к возврату слева. */
  readonly #leftReturn = new Set<IfStep>();

  get chosen(): IfPlacements {
    return this.#chosen;
  }

  get(step: IfStep): IfPlacement | undefined {
    return this.#chosen.get(step);
  }

  /** Запоминает по построенным веткам, какую из них лучше вести вниз. */
  observe(step: IfStep, down: Box, aside: Box): void {
    if (this.#chosen.has(step) || down.fallsThrough === aside.fallsThrough) return;
    this.#preferredDown.set(step, down.fallsThrough ? "yes" : "no");
    const abrupt = down.fallsThrough ? aside : down;
    if (abrupt.height === 0 && abrupt.jumps[0]?.kind === "continue") this.#leftReturn.add(step);
  }

  reset(): void {
    this.#chosen.clear();
    this.#preferredDown.clear();
    this.#leftReturn.clear();
  }

  preferredDown(): ReadonlyMap<IfStep, Branch> {
    return new Map(this.#preferredDown);
  }

  /** Размещение по наблюдениям: обрывающаяся ветка сбоку. */
  preferred(step: IfStep, down: Branch): IfPlacement {
    // Прямая линия continue к левому возврату из правой вершины прошла бы через ромб.
    return { down, side: this.#leftReturn.has(step) ? "left" : "right" };
  }

  set(step: IfStep, placement: IfPlacement): void {
    this.#chosen.set(step, placement);
  }

  delete(step: IfStep): void {
    this.#chosen.delete(step);
  }

  clear(): void {
    this.#chosen.clear();
  }
}

interface Attempt {
  readonly box: Box;
  readonly intersections: number;
  readonly turns: number;
  readonly next: Checkpoint;
}

/**
 * Строит часть программы с размещениями веток, которые дают меньше пересечений, затем —
 * больше веток по наблюдениям, затем — меньше изломов. Линии не проходят через фигуры.
 */
export function layoutWithBestPlacements(
  context: LayoutContext,
  body: readonly Step[],
  build: () => Box,
): Box {
  const placements = context.placements;
  const first = context.checkpoint();
  placements.reset();
  const baseline = build();
  const decisions = new Set(
    [...allSteps(body)].filter((step): step is IfStep => step.kind === "if"),
  );
  if (decisions.size === 0) return baseline;

  const assess = (box: Box): Attempt => ({
    box,
    intersections: intersectionCount(box.lines),
    turns: turnCount(box),
    next: context.checkpoint(),
  });
  const rebuild = () => {
    context.restore(first);
    return assess(build());
  };
  let best = assess(baseline);
  const preferredDown = placements.preferredDown();

  if (preferredDown.size > 0) {
    for (const [decision, down] of preferredDown) {
      placements.set(decision, placements.preferred(decision, down));
    }
    const combined = rebuild();
    if (
      combined.intersections <= best.intersections &&
      combined.turns <= best.turns &&
      !hitsShape(combined.box)
    ) {
      if (combined.intersections === 0) return combined.box;
      best = combined;
    } else {
      placements.clear();
    }
  }

  for (const decision of decisions) {
    const preferred = preferredDown.get(decision);
    if (preferred === undefined && best.intersections === 0) continue;
    let chosen = placements.get(decision);
    if (chosen && chosen.down === preferred && best.intersections === 0) continue;
    const previous = best;
    const trial = (placement: IfPlacement) => {
      placements.set(decision, placement);
      const candidate = rebuild();
      return candidate.intersections <= previous.intersections && !hitsShape(candidate.box)
        ? candidate
        : undefined;
    };
    const consider = (candidate: Attempt | undefined, placement: IfPlacement) => {
      if (!candidate) return;
      const prefersCandidate = placement.down === preferred;
      const prefersCurrent = (chosen?.down ?? "yes") === preferred;
      if (
        candidate.intersections < best.intersections ||
        (candidate.intersections === best.intersections &&
          ((prefersCandidate && !prefersCurrent) ||
            (prefersCandidate === prefersCurrent && candidate.turns < best.turns)))
      ) {
        best = candidate;
        chosen = placement;
      }
    };
    const firstDown = preferred ?? "yes";
    const downOptions = best.intersections > 0 ? [firstDown, otherBranch(firstDown)] : [firstDown];
    for (const down of downOptions) {
      const right: IfPlacement = { down, side: "right" };
      const candidate = trial(right);
      consider(candidate, right);
      if (!candidate || candidate.intersections > 0) {
        const left: IfPlacement = { down, side: "left" };
        const mirrored = trial(left);
        if (mirrored && (!candidate || mirrored.intersections < candidate.intersections)) {
          consider(mirrored, left);
        }
      }
    }
    if (chosen) placements.set(decision, chosen);
    else placements.delete(decision);
  }
  context.restore(best.next);
  return best.box;
}
