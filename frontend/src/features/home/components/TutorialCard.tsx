import { CustomIcon } from '../../../components/ui/CustomIcon';
import type { TutorialCardProps } from '../../../types/HomeTypes/tutorialCardProps.type';

interface TutorialStepProps extends TutorialCardProps {
  isLast?: boolean;
}

function TutorialCard({
  description,
  name,
  order,
  title,
  isLast = false,
}: TutorialStepProps) {
  return (
    <li className="relative pl-16 md:pt-16 md:pl-0">
      {/* Đường nối giữa các bước: dọc trên mobile, ngang từ md */}
      {!isLast && (
        <span
          className="bg-ink/15 absolute top-12 bottom-[-2.25rem] left-[1.375rem] w-px md:top-[1.375rem] md:right-[-2.5rem] md:bottom-auto md:left-14 md:h-px md:w-auto"
          aria-hidden="true"
        />
      )}
      <span className="bg-ink absolute top-0 left-0 flex h-11 w-11 items-center justify-center rounded-full text-base font-bold text-white tabular-nums">
        {order}
      </span>
      <div className="mb-2 flex items-center gap-2">
        <CustomIcon name={name} className="text-primary-dark h-5 w-5" />
        <h3 className="text-ink text-lg font-bold">{title}</h3>
      </div>
      <p className="text-graphite/70 max-w-xs leading-relaxed">{description}</p>
    </li>
  );
}

export default TutorialCard;
