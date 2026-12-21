export interface TopSearchedModel {
  modelId: string;
  modelName: string;
  brandName: string | null;
  searchCount: number;
}

export interface StaffDashboard {
  mySearches30d: number;
  viewedToday: number;
  favouriteCount: number;
  topSearchedModels: TopSearchedModel[];
}
