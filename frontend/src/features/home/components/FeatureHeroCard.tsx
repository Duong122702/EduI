import { CustomIcon } from '../../../components/ui/CustomIcon';
import type { FeatureCardProps } from '../../../types/HomeTypes/featureCardProps.type';

function FeatureHeroCard({
  name,
  description,
  title,
  className,
}: FeatureCardProps) {
  return (
    <li className="border-ink/15 border-t pt-6">
      <div className="bg-sheet mb-5 flex h-11 w-11 items-center justify-center rounded-lg">
        <CustomIcon name={name} className={className} />
      </div>
      <h3 className="text-ink mb-2 text-lg font-bold">{title}</h3>
      <p className="text-graphite/70 max-w-sm leading-relaxed">{description}</p>
    </li>
  );
}

export default FeatureHeroCard;
