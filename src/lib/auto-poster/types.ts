export type PostType =
  | "New Product Launch"
  | "Catchy Hook Reel"
  | "Skincare Routine / Tip"
  | "Offer / Restock";

export type MediaKind = "photo" | "reel";

export type GeneratedCaptions = {
  ig_caption: string;
  fb_caption: string;
  hashtags: string;
};

export type PublishRequestFields = {
  mediaKind: MediaKind;
  postType: PostType;
  productName: string;
  price: string;
  notes: string;
  igCaption: string;
  fbCaption: string;
  hashtags: string;
  postInstagram: boolean;
  postFacebook: boolean;
};

export type StepStatus = "pending" | "running" | "done" | "error";

export type PublishStep = {
  id: string;
  label: string;
  status: StepStatus;
  detail?: string;
};
