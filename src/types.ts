export type ColorMode = 'dark' | 'light';
export type NewsThemeKey = 'red' | 'navy' | 'emerald' | 'slate' | 'purple';
export type VaultThemeKey = 'emeraldDark' | 'oceanMidnight' | 'royalAmethyst' | 'roseNoir' | 'amberCarbon' | 'cleanLight';
export type WallpaperPattern = 'dots' | 'lines' | 'plain';
export type NotifStyle = 'mixed' | 'economy' | 'weather' | 'tech' | 'traffic';
export type ScreenName = 'auth' | 'news' | 'vault';
export type NewsNavTab = 'home' | 'trending' | 'saved';
export type VaultTab = 'chats' | 'status' | 'calls' | 'account';
export type ChatFilter = 'all' | 'unread' | 'group' | 'archived';
export type CallFilter = 'all' | 'missed' | 'video';

export type PlanTier = 'trial' | 'paid';
export type AccountStatus = 'active' | 'suspended';

export type FeatureKey =
  | 'onceView'
  | 'disappearing'
  | 'videoCall'
  | 'liveLocation'
  | 'polls'
  | 'decoyMode'
  | 'privacyBlur'
  | 'customThemes'
  | 'backupExport'
  | 'unlimitedChats';

export type FeatureMatrix = Record<FeatureKey, boolean>;

export interface SubscriptionPlanOption {
  id: string;
  name: string;
  durationDays: number;
  price: number;
  priceLabel: string;
  badge?: string;
  description: string;
  active: boolean;
  features: FeatureMatrix;
}

export interface TierConfig {
  trialDays: number;
  trialMaxChats: number;
  monthlyPriceLabel: string;
  yearlyPriceLabel: string;
  maintenanceNotice: string;
  trialFeatures: FeatureMatrix;
  paidFeatures: FeatureMatrix;
  plans: SubscriptionPlanOption[];
}

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  bio: string;
  avatarColor: string;
  avatarPhoto: string | null;
  identifier: string;
  password?: string;
  pin: string;
  plan?: PlanTier;
  activePlanId?: string | null;
  activePlanName?: string | null;
  status?: AccountStatus;
  isAdmin?: boolean;
  trialEndsAt?: number | null;
  paidUntil?: number | null;
  createdAt?: number;
  lastActiveAt?: number;
  featureOverrides?: Partial<FeatureMatrix>;
}

export interface ManagedUserRecord {
  id: string;
  name: string;
  username: string;
  bio: string;
  avatarColor: string;
  avatarPhoto: string | null;
  identifier: string;
  pin: string;
  plan: PlanTier;
  activePlanId?: string | null;
  activePlanName?: string | null;
  status: AccountStatus;
  isAdmin: boolean;
  trialEndsAt: number | null;
  paidUntil: number | null;
  createdAt: number;
  lastActiveAt: number;
  online: boolean;
  settings: AppSettings;
  featureOverrides: Partial<FeatureMatrix>;
  notes?: string;
}

export interface AdminMediaItem {
  id: string;
  source: 'chat' | 'story';
  chatId?: string;
  chatName: string;
  senderName: string;
  mediaType: 'image' | 'voice' | 'document' | 'location' | 'story_image' | 'once_view';
  content: string | null;
  caption?: string;
  fileName?: string;
  fileSize?: string;
  duration?: string;
  lat?: number;
  lng?: number;
  onceOpened?: boolean;
  timestamp: number;
}

export interface AdminAuditLog {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  timestamp: number;
}

export interface UpgradeRequestRecord {
  id: string;
  userId: string;
  userName: string;
  identifier: string;
  billingCycle: 'monthly' | 'yearly' | 'custom';
  planId?: string;
  planName?: string;
  durationDays?: number;
  priceLabel?: string;
  paymentNote: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: number;
}

export interface RegisteredDeviceRecord {
  deviceKey: string;
  deviceId: string;
  deviceFingerprint: string;
  deviceLabel: string;
  userId: string;
  username: string;
  identifier: string;
  registeredAt: number;
}

export interface AdminOverviewPayload {
  users: ManagedUserRecord[];
  chats: ChatThread[];
  stories: StoryItem[];
  callLogs: CallLogItem[];
  media: AdminMediaItem[];
  tierConfig: TierConfig;
  adminAllowlist: string[];
  registeredDevices: RegisteredDeviceRecord[];
  auditLogs: AdminAuditLog[];
  upgradeRequests: UpgradeRequestRecord[];
  stats: {
    totalUsers: number;
    onlineUsers: number;
    paidUsers: number;
    trialUsers: number;
    suspendedUsers: number;
    totalChats: number;
    totalMessages: number;
    totalMedia: number;
    totalCalls: number;
    pendingUpgrades: number;
    blockedDevices: number;
  };
  envPasscodeConfigured: boolean;
}

export interface SecretGesturesConfig {
  tripleTap: boolean;
  longPress: boolean;
  searchPin: boolean;
  doubleDate: boolean;
}

export interface AppSettings {
  portalName: string;
  colorMode: ColorMode;
  notifStyle: NotifStyle;
  activeCategories: string[];
  showMicrodot: boolean;
  gestures: SecretGesturesConfig;
  newsTheme: NewsThemeKey;
  vaultTheme: VaultThemeKey;
  wallpaper: WallpaperPattern;
  decoyEnabled: boolean;
  decoyPin: string;
  biometricEnabled: boolean;
  autoLockOnBlur: boolean;
  idleLockSeconds: number;
}

export interface NewsArticle {
  id: string;
  category: string;
  title: string;
  summary: string;
  time: string;
  author: string;
  gradient: string;
  emoji: string;
  body: string[];
}

export interface CamouflageHeadline {
  cat: string;
  title: string;
  articleId: string;
}

export interface PushBannerItem extends CamouflageHeadline {
  id: string;
  exiting?: boolean;
}

export interface ReplyRef {
  id: string;
  senderName: string;
  preview: string;
}

export interface PollOption {
  label: string;
  votes: number;
  voters?: string[];
  myVote?: boolean;
}

export interface MessageMeta {
  lat?: number;
  lng?: number;
  duration?: string;
  liveActive?: boolean;
  fileName?: string;
  fileSize?: string;
  options?: PollOption[];
}

export type MessageType =
  | 'text'
  | 'image'
  | 'voice'
  | 'gif'
  | 'location'
  | 'document'
  | 'poll'
  | 'call_log';

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  senderUserId?: string;
  senderName?: string;
  type: MessageType;
  content: string | null;
  caption?: string;
  meta?: MessageMeta;
  timestamp: number;
  status?: 'sent' | 'delivered' | 'read';
  starred?: boolean;
  reactions?: string[];
  onceView?: boolean;
  onceOpened?: boolean;
  replyTo?: ReplyRef | null;
  expiresAt?: number | null;
}

export interface ChatThread {
  id: string;
  name: string;
  username: string;
  avatar: string;
  color: string;
  online: boolean;
  isGroup: boolean;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  unread: number;
  disappearSeconds: number;
  messages: ChatMessage[];
}

export interface StoryItem {
  id: string;
  isMine?: boolean;
  authorId?: string;
  name: string;
  avatar: string;
  color: string;
  time: string;
  createdAt?: number;
  text: string;
  image?: string | null;
  bg: string;
  viewed: boolean;
}

export interface CallLogItem {
  id: string;
  chatId: string;
  name: string;
  avatar: string;
  color: string;
  type: 'voice' | 'video';
  direction: 'incoming' | 'outgoing' | 'missed';
  missed: boolean;
  duration: string;
  timestamp: number;
}

export interface DirectoryUser {
  id: string;
  name: string;
  username: string;
  phone: string;
  bio: string;
  color: string;
  online: boolean;
  verified: boolean;
  isLivePeer?: boolean;
}

export interface ActiveCallState {
  active: boolean;
  type: 'voice' | 'video';
  chatId: string | null;
  connected: boolean;
  seconds: number;
  muted: boolean;
  speaker: boolean;
  disguised: boolean;
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  desc: string;
  onYes: (() => void) | null;
}
