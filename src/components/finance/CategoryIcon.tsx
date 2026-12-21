import React from 'react';
import {
  Utensils,
  Car,
  Home,
  ShoppingBag,
  User,
  Stethoscope,
  GraduationCap,
  Landmark,
  Wifi,
  Tag
} from 'lucide-react';

interface CategoryIconProps {
  iconName?: string;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ iconName, className = 'w-4 h-4' }) => {
  switch (iconName) {
    case 'Utensils':
      return <Utensils className={className} />;
    case 'Car':
      return <Car className={className} />;
    case 'Home':
      return <Home className={className} />;
    case 'ShoppingBag':
      return <ShoppingBag className={className} />;
    case 'User':
      return <User className={className} />;
    case 'Stethoscope':
      return <Stethoscope className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Landmark':
      return <Landmark className={className} />;
    case 'Wifi':
      return <Wifi className={className} />;
    case 'Tag':
    default:
      return <Tag className={className} />;
  }
};
