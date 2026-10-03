const useIsMac = (): boolean => {
	return navigator.userAgent.includes("Mac");
};

export { useIsMac };
