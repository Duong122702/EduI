import { CustomIcon } from '../../../components/ui/CustomIcon';
import type { HeroCardProps } from '../../../types/HomeTypes/heroCardProps.type';

function HeroCard({ name, className, title, description }: HeroCardProps) {
  return (
    <li className="flex gap-3">
      <CustomIcon
        name={name}
        className={`text-primary-dark mt-0.5 shrink-0 ${className ?? ''}`}
      />
      <div>
        <p className="text-ink font-semibold">{title}</p>
        <p className="text-graphite/65 mt-1 text-sm leading-relaxed">
          {description}
        </p>
      </div>
    </li>
  );
}

export default HeroCard;
