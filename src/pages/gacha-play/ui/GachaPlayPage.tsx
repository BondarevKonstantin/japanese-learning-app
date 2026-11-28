import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import { useParams } from 'react-router-dom';
import { useGachaPlayOverview } from '@/pages/gacha-play/model/useGachaPlayOverview';
import { useGachaSpin } from '@/pages/gacha-play/model/useGachaSpin';
import { useGachaTestSpinAccess } from '@/pages/gacha-play/model/useGachaTestSpinAccess';
import { GachaFireflies } from '@/pages/gacha-play/ui/GachaFireflies';
import { GachaPlayControls } from '@/pages/gacha-play/ui/GachaPlayControls';
import { GachaRewardOverlay } from '@/pages/gacha-play/ui/GachaRewardOverlay';
import { routes } from '@/shared/config/routes';
import { BackButton } from '@/shared/ui/BackButton';

const gachaMachineSrc = '/assets/gacha/scene/gachapon.lottie';
const streetBackgroundSrc = '/assets/gacha/scene/japan-street.png';

export const GachaPlayPage = () => {
  const { courseId } = useParams<{ courseId: string }>();
  const { overview, isLoading, errorMessage, applySpinResult, reloadOverview } =
    useGachaPlayOverview(courseId);
  const isCourseCreator = useGachaTestSpinAccess(courseId);
  const {
    rewards,
    imageError,
    canRetryImages,
    isRetryingImages,
    realSpinError,
    testSpinError,
    playerError,
    isBusy,
    isLottieReady,
    dotLottieRefCallback,
    startTestSpin,
    startRealSpin,
    retryRewardImages,
    closeRewards,
  } = useGachaSpin(courseId, {
    onSpinCommitted: applySpinResult,
    onSpinOutcomeUnknown: reloadOverview,
  });

  const totalCards = overview?.totalCards ?? 0;
  const unlockedCount = overview?.unlockedCount ?? 0;
  const availablePulls = overview?.availablePulls ?? 0;
  const remainingCards = Math.max(0, totalCards - unlockedCount);
  const showTestSpin = isCourseCreator && !isLoading && errorMessage === '' && totalCards > 0;
  const canRealSpin =
    overview !== null &&
    !isLoading &&
    errorMessage === '' &&
    totalCards > 0 &&
    availablePulls > 0 &&
    isLottieReady &&
    !isBusy;

  if (!courseId) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background p-6 text-accent">
        Course id не найден
      </div>
    );
  }

  return (
    <main className="fixed inset-0 flex flex-col overflow-hidden bg-black">
      <img
        src={streetBackgroundSrc}
        alt=""
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
      />

      <GachaFireflies />

      <div className="pointer-events-none relative z-[2] flex min-h-0 flex-1 items-center justify-center px-4 pt-[max(5rem,calc(env(safe-area-inset-top)+3.5rem))] pb-4 [container-type:size]">
        <div className="aspect-square w-[min(100cqw,100cqh)] lg:ml-12 lg:mt-15">
          <DotLottieReact
            src={gachaMachineSrc}
            autoplay={false}
            loop={false}
            layout={{ fit: 'contain', align: [0.5, 0.5] }}
            dotLottieRefCallback={dotLottieRefCallback}
            className="block h-full w-full"
          />
        </div>
      </div>

      <div className="absolute top-[max(1rem,env(safe-area-inset-top))] left-[max(1rem,env(safe-area-inset-left))] z-20">
        <BackButton fallbackTo={routes.courseGacha.replace(':courseId', courseId)} label="Назад" />
      </div>

      <div className="relative z-10 mx-auto -mt-4 max-h-full min-h-0 w-full max-w-sm overflow-y-auto px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:absolute lg:top-24 lg:right-24 lg:mx-0 lg:mt-0 lg:max-h-none lg:w-64 lg:max-w-none lg:overflow-visible lg:px-0 lg:pt-0 lg:pb-0">
        <GachaPlayControls
          availablePulls={availablePulls}
          remainingCards={remainingCards}
          totalCards={totalCards}
          isLoading={isLoading}
          errorMessage={errorMessage}
          playerError={playerError}
          isSpinBusy={isBusy}
          canRealSpin={canRealSpin}
          onRealSpin={() => {
            void startRealSpin();
          }}
          realSpinError={realSpinError}
          showTestSpin={showTestSpin}
          onTestSpin={() => {
            void startTestSpin();
          }}
          testSpinError={testSpinError}
        />
      </div>

      {rewards ? (
        <GachaRewardOverlay
          cards={rewards}
          onClose={closeRewards}
          imageError={imageError}
          isRetryingImages={isRetryingImages}
          onRetryImages={
            canRetryImages
              ? () => {
                  void retryRewardImages();
                }
              : undefined
          }
        />
      ) : null}
    </main>
  );
};
