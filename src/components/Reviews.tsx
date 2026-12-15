import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Star, Quote, Maximize2, X } from "lucide-react";
import r1 from "@/assets/r1.png";
import r2 from "@/assets/r2.png";
import r3 from "@/assets/r3.png";
import r4 from "@/assets/r4.png";
import r5 from "@/assets/r5.png";
import { API_URL } from "@/config";
import { ImageWithFallback } from "./Portfolio";

interface Review {
  name: string;
  role: string;
  image: string;
  rating: number;
  date: string;
  _id?: string;
}

const ImageViewer = ({ src, onClose }: { src: string; onClose: () => void }) => {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] bg-black/95 flex items-center justify-center p-4 md:p-12 cursor-zoom-out"
      onClick={onClose}
    >
      <motion.button
        className="absolute top-6 right-6 text-white hover:text-[#8B76A2] bg-white/10 p-2 rounded-full backdrop-blur-md transition-colors z-[210] cursor-target"
        onClick={onClose}
        aria-label="Close image viewer"
      >
        <X size={32} />
      </motion.button>
      <motion.img
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        src={src}
        className="max-w-full max-h-full object-contain rounded-lg shadow-2xl cursor-target"
        onClick={(e) => e.stopPropagation()}
      />
    </motion.div>
  );
};

const FloatingReviewCard = ({
  review,
  onImageClick,
}: {
  review: Review;
  onImageClick: (src: string) => void;
}) => {
  return (
    <div
      className="relative group w-[330px] sm:w-[390px] shrink-0 mx-3.5 bg-gradient-to-br from-[#33303B]/95 via-card/95 to-[#24222A]/95 backdrop-blur-md border border-[#6E5D87]/30 hover:border-[#A595BF]/60 rounded-2xl p-5 flex flex-col shadow-[0_14px_40px_-14px_rgba(0,0,0,0.5)] hover:shadow-[0_18px_46px_-10px_rgba(110,93,135,0.28)] transition-all duration-300 hover:-translate-y-1.5 cursor-target"
      onClick={() => onImageClick(review.image)}
    >
      <div className="absolute top-4 right-5 text-[#6E5D87]/25 group-hover:text-[#A595BF]/45 transition-colors duration-300 pointer-events-none">
        <Quote size={34} />
      </div>

      <div className="flex gap-1 mb-3.5 text-[#A595BF]">
        {[...Array(review.rating || 5)].map((_, i) => (
          <Star key={i} size={14} fill="currentColor" />
        ))}
      </div>

      <div className="rounded-xl overflow-hidden border border-white/[0.07] bg-[#1F1D24] relative h-48 flex items-center justify-center mb-4 cursor-zoom-in">
        <ImageWithFallback
          src={review.image}
          alt={`Review by ${review.name}`}
          className="w-full h-full object-contain p-1 opacity-95 group-hover:opacity-100 transition-all duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
          <div className="bg-background/85 backdrop-blur-md px-4 py-1.5 rounded-full flex items-center gap-2 font-semibold shadow-xl border border-[#A595BF]/45 scale-90 group-hover:scale-100 transition-transform">
            <Maximize2 size={14} className="text-[#A595BF]" />
            <span className="text-xs">View Full</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 mt-auto pt-3.5 border-t border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[#6E5D87]/25 flex items-center justify-center text-[#A595BF] font-bold text-sm border border-[#6E5D87]/45 shrink-0">
            {review.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h4 className="font-bold text-sm text-foreground group-hover:text-[#A595BF] transition-colors duration-300 truncate">
              {review.name}
            </h4>
            <p className="text-xs text-muted-foreground truncate">{review.role}</p>
          </div>
        </div>
        {review.date && (
          <span className="text-[11px] text-muted-foreground/70 shrink-0">{review.date}</span>
        )}
      </div>
    </div>
  );
};

// Repeat items so half-track is guaranteed wider than ultrawide screens (zero loop seam)
function buildSeamlessHalf(items: Review[], minCards = 8): Review[] {
  if (items.length === 0) return [];
  const out: Review[] = [];
  while (out.length < minCards) {
    out.push(...items);
  }
  return out;
}

const Reviews = () => {
  const initialReviews: Review[] = [
    { name: "unipotatoo", role: "client", image: r1, rating: 5, date: "6 months ago" },
    { name: "kafer", role: "client", image: r2, rating: 5, date: "1 month ago" },
    { name: "Jay", role: "client", image: r3, rating: 5, date: "2 months ago" },
    { name: "nugget", role: "client", image: r4, rating: 5, date: "3 months ago" },
    { name: "nugget", role: "client", image: r5, rating: 5, date: "3 months ago" },
  ];

  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [viewerImage, setViewerImage] = useState<string | null>(null);

  useEffect(() => {
    const fetchAllReviews = async () => {
      try {
        const res = await fetch(`${API_URL}/api/reviews?_limit=20&t=${Date.now()}`);
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setReviews([...data, ...initialReviews]);
        }
      } catch (error) {
        console.error("Failed to fetch reviews:", error);
      }
    };
    fetchAllReviews();
  }, []);

  useEffect(() => {
    if (viewerImage) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
  }, [viewerImage]);

  const rowOneSeed = reviews.filter((_, idx) => idx % 2 === 0);
  const rowTwoSeed = reviews.filter((_, idx) => idx % 2 === 1);
  const rowOneHalf = buildSeamlessHalf(rowOneSeed.length >= 2 ? rowOneSeed : reviews, 8);
  const rowTwoHalf = buildSeamlessHalf(rowTwoSeed.length >= 2 ? rowTwoSeed : [...reviews].reverse(), 8);

  return (
    <section id="reviews" className="py-32 relative overflow-hidden">
      <div className="container mx-auto px-6 relative z-10">
        <div className="text-center mb-16">
          <span className="inline-flex items-center gap-2 text-[#A595BF] text-sm font-medium mb-4 tracking-[0.2em] uppercase">
            <Star size={15} />
            Testimonials
          </span>
          <h2 className="font-display font-normal uppercase tracking-[-0.01em] text-6xl md:text-8xl text-[#6E5D87]">Client Reviews</h2>
        </div>
      </div>

      {/* Infinite Floating Marquee with Seamless Side-Border Alpha Mask Blend-Ins */}
      <div
        className="relative w-full space-y-7"
        style={{
          WebkitMaskImage:
            "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 6%, #000 15%, #000 85%, rgba(0,0,0,0.45) 94%, transparent 100%)",
          maskImage:
            "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 6%, #000 15%, #000 85%, rgba(0,0,0,0.45) 94%, transparent 100%)",
        }}
      >
        {/* Row 1: Flows Left */}
        <div className="overflow-hidden">
          <div className="animate-marquee pause-hover py-2" style={{ animationDuration: "52s" }}>
            {[...rowOneHalf, ...rowOneHalf].map((review, i) => (
              <FloatingReviewCard
                key={`r1-${review._id || review.name}-${i}`}
                review={review}
                onImageClick={(src) => setViewerImage(src)}
              />
            ))}
          </div>
        </div>

        {/* Row 2: Flows Right */}
        <div className="overflow-hidden">
          <div className="animate-marquee-reverse pause-hover py-2" style={{ animationDuration: "58s" }}>
            {[...rowTwoHalf, ...rowTwoHalf].map((review, i) => (
              <FloatingReviewCard
                key={`r2-${review._id || review.name}-${i}`}
                review={review}
                onImageClick={(src) => setViewerImage(src)}
              />
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {viewerImage && (
          <ImageViewer src={viewerImage} onClose={() => setViewerImage(null)} />
        )}
      </AnimatePresence>
    </section>
  );
};

export default Reviews;
