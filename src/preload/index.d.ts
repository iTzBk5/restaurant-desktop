import type { RestaurantApi } from '../shared/api'

declare global {
  interface Window {
    restaurant: RestaurantApi
  }
}

export {}
