import React from 'react';
import HeroBlock from '@/components/landing/blocks/HeroBlock';
import LogoMarqueeBlock from '@/components/landing/blocks/LogoMarqueeBlock';
import FeatureGridBlock from '@/components/landing/blocks/FeatureGridBlock';
import ProductsBlock from '@/components/landing/blocks/ProductsBlock';
import StatsBlock from '@/components/landing/blocks/StatsBlock';
import RichTextBlock from '@/components/landing/blocks/RichTextBlock';
import ImageBlock from '@/components/landing/blocks/ImageBlock';
import VideoBlock from '@/components/landing/blocks/VideoBlock';
import PricingBlock from '@/components/landing/blocks/PricingBlock';
import TestimonialsBlock from '@/components/landing/blocks/TestimonialsBlock';
import FaqBlock from '@/components/landing/blocks/FaqBlock';
import CtaBannerBlock from '@/components/landing/blocks/CtaBannerBlock';
import SpacerBlock from '@/components/landing/blocks/SpacerBlock';

// block.type -> section component. A LandingContent block only stores its type
// and data; the markup for each type lives in src/components/landing/blocks.
const BLOCK_COMPONENTS = {
  hero: HeroBlock,
  logo_marquee: LogoMarqueeBlock,
  feature_grid: FeatureGridBlock,
  products: ProductsBlock,
  stats: StatsBlock,
  richtext: RichTextBlock,
  image: ImageBlock,
  video: VideoBlock,
  pricing: PricingBlock,
  testimonials: TestimonialsBlock,
  faq: FaqBlock,
  cta_banner: CtaBannerBlock,
  spacer: SpacerBlock,
};

export default function BlockRenderer({ block }) {
  if (!block || block.visible === false) return null;
  const Component = BLOCK_COMPONENTS[block.type];
  if (!Component) return null;
  return <Component data={block.data || {}} />;
}