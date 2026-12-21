import type { Screen } from '@/screens';
import { ItemsPage, FavouritesPage, RecentPage } from '@/pages/catalogue/items';
import { ApprovalsPage, ScheduledPage } from '@/pages/catalogue/prices';
import { BrandsPage, CategoriesPage } from '@/pages/catalogue/masters';
import { BranchStockPage } from '@/pages/catalogue/stock';

export const screens: Screen[] = [
  { path: '/favourites', label: 'Favourites', group: 'Catalogue', needs: ['ENGAGEMENT.VIEW'], element: <FavouritesPage /> },
  { path: '/recent', label: 'Recently viewed', group: 'Catalogue', needs: ['ENGAGEMENT.VIEW'], element: <RecentPage /> },
  { path: '/items', label: 'Items', group: 'Catalogue', needs: ['ITEM.VIEW'], element: <ItemsPage /> },
  { path: '/branch-stock', label: 'Branch stock', group: 'Catalogue', needs: ['STOCK.MODULE', 'STOCK.VIEW'], element: <BranchStockPage /> },
  { path: '/scheduled-prices', label: 'Scheduled prices', group: 'Catalogue', needs: ['PRICE.MODULE', 'PRICE.VIEW'], element: <ScheduledPage /> },
  { path: '/price-approvals', label: 'Price approvals', group: 'Catalogue', needs: ['PRICE.MODULE', 'PRICE.VIEW'], anyOf: ['PRICE.CREATE', 'PRICE.APPROVE'], element: <ApprovalsPage /> },
  { path: '/brands', label: 'Brands', group: 'Catalogue', needs: ['BRAND.MODULE', 'BRAND.VIEW'], element: <BrandsPage /> },
  { path: '/categories', label: 'Categories', group: 'Catalogue', needs: ['CATEGORY.MODULE', 'CATEGORY.VIEW'], element: <CategoriesPage /> },
];
