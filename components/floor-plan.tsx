import type { BuildingDocument, RoomType } from "../lib/studio/document";
import { bounds, interpolate, length, roomSchedule, vertexMap } from "../lib/studio/planar";

const roomColors: Partial<Record<RoomType, string>> = {
  Bedroom: "#e8d7c4", Lounge: "#f7e6d0", Kitchen: "#f7e6d0", Bathroom: "#d9c4ad", Passage: "#f8f1e7",
};

export function FloorPlan({ model }: { model: BuildingDocument }) {
  return <div className="plan-grid" data-floors={model.levels.length}>
    {model.levels.map((floor) => {
      const { x, y, width, height } = bounds(floor.vertices);
      const vertices = vertexMap(floor);
      return <figure key={floor.id} className="plan">
        <figcaption>{floor.name}</figcaption>
        <svg role="img" aria-label={`${floor.name} conceptual plan`} viewBox={`${x - 550} ${y - 550} ${width + 1100} ${height + 1100}`}>
          {roomSchedule(floor).map((room) => <g key={room.id} data-room={room.name}>
            <polygon points={room.polygon.map((point) => `${point.x},${point.y}`).join(" ")} fill={roomColors[room.type] ?? "#d9c4ad"} />
            <text x={room.bounds.x + room.bounds.width / 2} y={room.bounds.y + room.bounds.height / 2} textAnchor="middle"
              dominantBaseline="central" fontSize="370" fill="#382b24">{room.name}</text>
          </g>)}
          {floor.walls.map((wall) => {
            const a = vertices.get(wall.start)!;
            const b = vertices.get(wall.end)!;
            const run = length(a, b);
            return <g key={wall.id} data-wall={wall.id}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#483729" strokeWidth={wall.thickness * .65} />
              {floor.openings.filter((opening) => opening.wall === wall.id).map((opening) => {
                const from = interpolate(a, b, opening.offset / run);
                const to = interpolate(a, b, (opening.offset + opening.width) / run);
                return <line key={opening.id} data-opening={opening.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                  stroke={opening.swing === "none" ? "#8b9d9d" : "#f3ede5"} strokeWidth={wall.thickness * .65} />;
              })}
            </g>;
          })}
        </svg>
      </figure>;
    })}
  </div>;
}
