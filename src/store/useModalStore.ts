import { create } from 'zustand';

export type ModalType =
  | 'HELP_DETAIL'
  | 'GITHUB_UPDATE'
  | 'WIZARD_GUIDE'
  | 'REBOOT_GUIDANCE';

interface ModalState {
  activeModal: ModalType | null;
  modalData: any;
  openModal: (type: ModalType, data?: any) => void;
  closeModal: () => void;
}

export const useModalStore = create<ModalState>((set) => ({
  activeModal: null,
  modalData: null,
  openModal: (type, data = null) => set({ activeModal: type, modalData: data }),
  closeModal: () => set({ activeModal: null, modalData: null }),
}));
