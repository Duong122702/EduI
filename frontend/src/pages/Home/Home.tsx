import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/700-italic.css';
import '@fontsource/be-vietnam-pro/800.css';
import { Button } from '../../components/ui/Button';
import { CustomIcon } from '../../components/ui/CustomIcon';
import FlexibleTabs from '../../components/ui/FlexibleTabs';
import { featureHeroData } from '../../constants/featureHeroPaths';
import { heroCardPaths } from '../../constants/heroCardPaths';
import { tutorialCardPaths } from '../../constants/tutorialCardPaths';
import AnswerSheet from '../../features/home/components/AnswerSheet';
import FeatureHeroCard from '../../features/home/components/FeatureHeroCard';
import HeroCard from '../../features/home/components/HeroCard';
import TutorialCard from '../../features/home/components/TutorialCard';
import Footer from '../../features/home/Footer/Footer';
import Header from '../../features/home/Header';

type Audience = 'student' | 'teacher';

const ROOM_CODE_MAX = 8;

function Home() {
  const [currentTab, setCurrentTab] = useState<Audience>('student');
  const [roomCode, setRoomCode] = useState('');

  const steps =
    currentTab === 'student'
      ? tutorialCardPaths.slice(3, 6)
      : tutorialCardPaths.slice(0, 3);

  const handleJoin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roomCode) return;
    // TODO: điều hướng tới phòng thi khi route dành cho thí sinh được tạo.
  };

  return (
    <div className="font-display text-graphite bg-white antialiased">
      <Header />

      {/* Hero: nhập mã phòng thi + phiếu trả lời được chấm tự động */}
      <section id="home" className="scroll-mt-16 overflow-x-clip">
        <div className="container mx-auto grid max-w-7xl items-center gap-16 px-4 pt-14 pb-20 md:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-24 lg:pb-28">
          <div>
            <h1 className="text-ink max-w-xl text-4xl leading-[1.1] font-extrabold tracking-tight text-balance md:text-5xl lg:text-[3.5rem]">
              Thi trắc nghiệm trực tuyến, có điểm ngay khi nộp bài
            </h1>
            <p className="text-graphite/75 mt-6 max-w-lg text-lg leading-relaxed">
              Giáo viên tải đề lên và gửi mã phòng thi. Học sinh làm bài trên
              mọi thiết bị, hệ thống tự chấm và trả kết quả trong vài giây.
            </p>

            <form
              onSubmit={handleJoin}
              className="mt-10 max-w-lg"
              aria-label="Vào phòng thi"
            >
              <label
                htmlFor="room-code"
                className="text-ink mb-2 block text-sm font-semibold"
              >
                Mã phòng thi
              </label>
              <div className="border-ink/20 focus-within:border-primary-dark focus-within:ring-primary-dark/15 flex flex-col gap-2 rounded-xl border bg-white p-2 transition-[border-color,box-shadow] focus-within:ring-4 sm:flex-row">
                <input
                  id="room-code"
                  name="room-code"
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, ROOM_CODE_MAX)
                    )
                  }
                  placeholder="Ví dụ: 4K7Q2B"
                  autoComplete="off"
                  spellCheck={false}
                  className="text-ink placeholder:text-graphite/35 min-w-0 flex-1 bg-transparent px-3 py-3 text-xl font-bold tracking-[0.18em] tabular-nums outline-none placeholder:font-medium placeholder:tracking-normal"
                />
                <Button
                  type="submit"
                  variant="orange"
                  size="xl"
                  disabled={!roomCode}
                  className="gap-2 rounded-lg px-6 font-bold"
                >
                  Vào phòng thi
                  <CustomIcon name="arrowRight" className="h-5 w-5" />
                </Button>
              </div>
              <p className="text-graphite/65 mt-4 text-sm">
                Bạn là giáo viên?{' '}
                <Link
                  to="/auth"
                  className="text-primary-dark hover:text-ink font-semibold underline underline-offset-4 transition-colors"
                >
                  Tạo đề thi miễn phí
                </Link>
              </p>
            </form>
          </div>

          <AnswerSheet />
        </div>

        <div className="border-ink/10 bg-sheet border-y">
          <ul className="container mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
            {heroCardPaths.map((item) => (
              <HeroCard key={item.name} {...item} />
            ))}
          </ul>
        </div>
      </section>

      {/* Tính năng */}
      <section id="features" className="scroll-mt-16 py-24 lg:py-32">
        <div className="container mx-auto grid max-w-7xl gap-12 px-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <h2 className="text-ink text-3xl leading-tight font-extrabold tracking-tight md:text-4xl">
                Công cụ cho một kỳ thi công bằng
              </h2>
              <p className="text-graphite/70 mt-4 max-w-sm text-lg leading-relaxed">
                Đề được trộn cho từng thí sinh, bài được lưu liên tục và điểm
                được chấm theo cùng một đáp án.
              </p>
            </div>
          </div>
          <ul className="grid gap-x-12 gap-y-14 sm:grid-cols-2 lg:col-span-8">
            {featureHeroData.map((data) => (
              <FeatureHeroCard key={data.name} {...data} />
            ))}
          </ul>
        </div>
      </section>

      {/* Cách hoạt động */}
      <section
        id="tutorials"
        className="bg-sheet border-ink/10 scroll-mt-16 border-y py-24 lg:py-32"
      >
        <div className="container mx-auto max-w-7xl px-4">
          <div className="mb-14 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl">
              <h2 className="text-ink text-3xl leading-tight font-extrabold tracking-tight md:text-4xl">
                Ba bước từ đề thi đến bảng điểm
              </h2>
              <p className="text-graphite/70 mt-4 text-lg leading-relaxed">
                Chọn vai trò của bạn để xem quy trình.
              </p>
            </div>
            <FlexibleTabs
              tabs={[
                { id: 'student', label: 'Học sinh' },
                { id: 'teacher', label: 'Giáo viên' },
              ]}
              activeTabId={currentTab}
              onChange={(id) => setCurrentTab(id as Audience)}
              variant="pill"
              size="large"
              className="mx-0 mb-0 w-full max-w-xs shrink-0"
            />
          </div>

          <ol
            key={currentTab}
            className="animate-in fade-in slide-in-from-bottom-2 grid gap-10 duration-300 motion-reduce:animate-none md:grid-cols-3 md:gap-12"
          >
            {steps.map((step, i) => (
              <TutorialCard
                key={step.name}
                {...step}
                isLast={i === steps.length - 1}
              />
            ))}
          </ol>
        </div>
      </section>

      {/* Lời mời cuối trang */}
      <section className="bg-ink">
        <div className="container mx-auto grid max-w-7xl items-end gap-10 px-4 py-20 lg:grid-cols-[1.4fr_1fr] lg:py-24">
          <h2 className="max-w-2xl text-3xl leading-tight font-extrabold tracking-tight text-balance text-white md:text-5xl">
            Tạo đề thi đầu tiên của bạn trong 5 phút
          </h2>
          <div>
            <p className="text-lg leading-relaxed text-white/75">
              Miễn phí, không cần cài đặt. Tải đề từ file Word hoặc soạn trực
              tiếp trên hệ thống.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                size="xl"
                className="text-ink rounded-lg bg-white font-bold hover:bg-white/90 focus-visible:ring-white/50"
              >
                <Link to="/auth">Tạo tài khoản giáo viên</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="xl"
                className="rounded-lg border-white/30 bg-transparent font-semibold text-white hover:bg-white/10 hover:text-white focus-visible:ring-white/50"
              >
                <Link to="/auth">Đăng nhập</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}

export default Home;
