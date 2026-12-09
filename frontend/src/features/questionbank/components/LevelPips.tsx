import {
  LEVEL_SCALE,
  QUESTION_LEVELS,
  levelIndex,
} from '@/constants/levelScale';

/** Mức độ hiển thị như 4 ô trắc nghiệm: tô đến mức của câu hỏi. */
export function LevelPips({ level }: { level?: string | null }) {
  const index = levelIndex(level);

  if (index < 0) {
    return <span className="text-graphite/50 text-sm">Chưa xếp mức</span>;
  }

  const { fill } = LEVEL_SCALE[QUESTION_LEVELS[index]];

  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden="true" className="flex gap-0.5">
        {QUESTION_LEVELS.map((_, i) => (
          <span
            key={i}
            className="size-2.5 rounded-full border"
            style={
              i <= index
                ? { backgroundColor: fill, borderColor: fill }
                : { borderColor: '#b9c6c4' }
            }
          />
        ))}
      </span>
      <span className="text-graphite text-sm">{level}</span>
    </span>
  );
}
